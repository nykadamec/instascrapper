#!/usr/bin/env node

/**
 * Script to detect all content for user 'nykcze' from R2 storage
 * and generate SQL queries for history insertion to D1 database
 */

const { S3Client, ListObjectsV2Command, GetObjectCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');
const path = require('path');

// Cloudflare R2 Configuration
const R2_CONFIG = {
  account: 'fc177d2153a86a2a5b3f91eef89da2bc',
  accessKeyId: '74ed26ca303ce1e01c3d12c4561a5b09',
  secretAccessKey: '01dc27674c64020cea71fe59c7adb89c2e6c05b4e7889f2ce0837ec209f9249c',
  bucketName: 'instascrapper-data',
  publicEndpoint: 'https://data.insta.adamec.pro'
};

// Initialize S3 client for R2
const s3Client = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_CONFIG.account}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_CONFIG.accessKeyId,
    secretAccessKey: R2_CONFIG.secretAccessKey
  }
});

/**
 * List all objects for a specific user in R2
 */
async function listUserContent(userId) {
  const allObjects = [];
  let continuationToken = null;

  console.log(`🔍 Searching for content belonging to user: ${userId}`);
  
  do {
    try {
      const command = new ListObjectsV2Command({
        Bucket: R2_CONFIG.bucketName,
        Prefix: `${userId}/`,
        ContinuationToken: continuationToken
      });

      const response = await s3Client.send(command);
      
      if (response.Contents) {
        allObjects.push(...response.Contents);
      }
      
      continuationToken = response.NextContinuationToken;
      
      if (response.Contents) {
        console.log(`📁 Found ${response.Contents.length} objects (total: ${allObjects.length})`);
      }
      
    } catch (error) {
      console.error(`❌ Error listing objects: ${error.message}`);
      break;
    }
  } while (continuationToken);

  return allObjects;
}

/**
 * Group objects by postcode (folder structure)
 */
function groupByPostcode(objects) {
  const grouped = {};
  
  objects.forEach(obj => {
    const key = obj.Key;
    const parts = key.split('/');
    
    if (parts.length >= 2) {
      const userId = parts[0];
      const postcode = parts[1];
      
      if (!grouped[postcode]) {
        grouped[postcode] = [];
      }
      
      grouped[postcode].push({
        key: key,
        size: obj.Size,
        lastModified: obj.LastModified,
        url: `${R2_CONFIG.publicEndpoint}/${key}`
      });
    }
  });
  
  return grouped;
}

/**
 * Generate batched INSERT statements (max 10 records per batch)
 */
function generateHistorySQL(userId, groupedContent) {
  const records = [];
  const formattedTimestamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const BATCH_SIZE = 10; // Limit records per batch to avoid timeout
  
  Object.entries(groupedContent).forEach(([postcode, files]) => {
    // Create history ID in timestamp-random style (e.g., 1759274097489-1ubd3dciq)
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 13); // 11 characters like example
    const historyId = `${timestamp}-${randomSuffix}`;
    
    // Create JSON with image data matching existing schema
    const images = files.map((file, index) => ({
      r2Key: file.key,
      r2Url: file.url,
      caption: 'Imported from R2 storage',
      type: 'Image',
      url: file.url,
      cached: true
    }));
    
    // Generate URL for the Instagram post (mock URL - adjust as needed)
    const postUrl = `https://www.instagram.com/p/${postcode}/`;
    
    // Add record to array
    records.push({
      id: historyId,
      user_id: userId,
      url: postUrl,
      username: 'Unknown',
      caption: 'Imported from R2 storage',
      images: JSON.stringify(images).replace(/'/g, "''"),
      searched_at: formattedTimestamp,
      postcode: postcode,
      imageCount: files.length,
      totalSize: files.reduce((sum, file) => sum + file.size, 0)
    });
  });
  
  // Generate batched INSERT statements
  if (records.length === 0) {
    return { sql: '-- No records found', records: [] };
  }
  
  const batches = [];
  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    const batch = records.slice(i, i + BATCH_SIZE);
    const values = batch.map(record => 
      `('${record.id}', '${record.user_id}', '${record.url}', '${record.username}', '${record.caption}', '${record.images}', '${record.searched_at}')`
    ).join(',\n  ');
    
    const sql = `INSERT INTO history (
  id, 
  user_id, 
  url, 
  username, 
  caption, 
  images, 
  searched_at
) VALUES
  ${values};`;
    
    batches.push({
      sql: sql,
      batchNumber: Math.floor(i / BATCH_SIZE) + 1,
      recordCount: batch.length,
      records: batch
    });
  }
  
  return {
    batches: batches,
    records: records,
    totalBatches: batches.length
  };
}

/**
 * Main function
 */
async function main() {
  const userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8';
  
  console.log('🚀 Starting R2 content detection for user nykcze');
  console.log('='.repeat(50));
  
  try {
    // Step 1: List all content for the user
    const userObjects = await listUserContent(userId);
    
    if (userObjects.length === 0) {
      console.log('❌ No content found for user nykcze');
      return;
    }
    
    // Step 2: Group content by postcode
    const groupedContent = groupByPostcode(userObjects);
    const postcodes = Object.keys(groupedContent);
    
    console.log(`\n📊 Summary:`);
    console.log(`   Total objects: ${userObjects.length}`);
    console.log(`   Unique postcodes: ${postcodes.length}`);
    console.log(`   Total size: ${(userObjects.reduce((sum, obj) => sum + obj.Size, 0) / 1024 / 1024).toFixed(2)} MB`);
    
    // Step 3: Generate batched INSERT statements
    const sqlResult = generateHistorySQL(userId, groupedContent);
    
    console.log(`\n📝 Generated ${sqlResult.totalBatches} batches with ${sqlResult.records.length} total records for D1 insertion`);
    
    // Step 4: Save SQL statements to files (one per batch)
    const batchFiles = [];
    sqlResult.batches.forEach((batch, index) => {
      const sqlFileName = `nykcze-history-batch-${batch.batchNumber}-of-${sqlResult.totalBatches}.sql`;
      let sqlContent = `-- Batch ${batch.batchNumber} of ${sqlResult.totalBatches} for importing nykcze's R2 content\n`;
      sqlContent += `-- Generated: ${new Date().toISOString()}\n`;
      sqlContent += `-- Records in this batch: ${batch.recordCount}\n`;
      sqlContent += `-- Total records: ${sqlResult.records.length}\n\n`;
      
      sqlContent += `-- Clear existing history for user (optional)\n`;
      sqlContent += `-- DELETE FROM history WHERE user_id = '${userId}';\n\n`;
      
      sqlContent += `-- Batch insert statement\n`;
      sqlContent += batch.sql + '\n';
      
      fs.writeFileSync(sqlFileName, sqlContent);
      batchFiles.push(sqlFileName);
      console.log(`💾 Batch ${batch.batchNumber} saved to: ${sqlFileName} (${batch.recordCount} records)`);
    });
    
    // Step 5: Create master SQL file that executes all batches
    const masterFileName = `nykcze-history-master-${new Date().toISOString().split('T')[0]}.sql`;
    let masterContent = `-- Master SQL file for importing nykcze's R2 content\n`;
    masterContent += `-- Generated: ${new Date().toISOString()}\n`;
    masterContent += `-- Total batches: ${sqlResult.totalBatches}\n`;
    masterContent += `-- Total records: ${sqlResult.records.length}\n\n`;
    
    masterContent += `-- Execute each batch file in order\n`;
    batchFiles.forEach((file, index) => {
      masterContent += `-- Batch ${index + 1}: ${file}\n`;
    });
    masterContent += `\n-- Execute these files one by one to avoid timeouts\n`;
    
    fs.writeFileSync(masterFileName, masterContent);
    console.log(`📄 Master file saved to: ${masterFileName}`);
    
    // Step 6: Display detailed breakdown
    console.log(`\n📋 Detailed breakdown:`);
    sqlResult.records.forEach(record => {
      console.log(`   ${record.postcode}: ${record.imageCount} images (${(record.totalSize / 1024).toFixed(0)} KB)`);
    });
    
    // Step 7: Create summary report
    const report = {
      userId: userId,
      totalObjects: userObjects.length,
      totalPostcodes: postcodes.length,
      totalSizeMB: (userObjects.reduce((sum, obj) => sum + obj.Size, 0) / 1024 / 1024).toFixed(2),
      postcodes: postcodes,
      batchFiles: batchFiles,
      masterFile: masterFileName,
      totalRecords: sqlResult.records.length,
      totalBatches: sqlResult.totalBatches,
      recordsPerBatch: 10,
      generatedAt: new Date().toISOString()
    };
    
    const reportFileName = `nykcze-content-report-${new Date().toISOString().split('T')[0]}.json`;
    fs.writeFileSync(reportFileName, JSON.stringify(report, null, 2));
    console.log(`📄 Summary report saved to: ${reportFileName}`);
    
    console.log('\n✅ Content detection completed successfully!');
    console.log(`🎯 Ready to execute ${sqlResult.totalBatches} batch files with ${sqlResult.records.length} total records in D1 database`);
    console.log(`💡 Execute batch files one by one to avoid timeout issues`);
    
  } catch (error) {
    console.error('❌ Error during content detection:', error.message);
    process.exit(1);
  }
}

// Run the script
if (require.main === module) {
  main().catch(console.error);
}

module.exports = {
  listUserContent,
  groupByPostcode,
  generateHistorySQL,
  R2_CONFIG
};