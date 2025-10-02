#!/bin/bash

# Script to execute all batch SQL files to D1 database
# Usage: ./run-batches.sh [start-batch-number]

START_BATCH=${1:-1}
TOTAL_BATCHES=13

echo "🚀 Starting batch import to D1 database"
echo "📊 Total batches: $TOTAL_BATCHES"
echo "🎯 Starting from batch: $START_BATCH"
echo "=================================="

for i in $(seq $START_BATCH $TOTAL_BATCHES); do
    BATCH_FILE="nykcze-history-batch-$i-of-$TOTAL_BATCHES.sql"
    
    echo "📝 Executing batch $i/$TOTAL_BATCHES: $BATCH_FILE"
    
    if [ ! -f "$BATCH_FILE" ]; then
        echo "❌ File not found: $BATCH_FILE"
        exit 1
    fi
    
    # Execute batch with retry logic
    RETRY_COUNT=0
    MAX_RETRIES=3
    
    while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
        if npx wrangler d1 execute instascrapper --file "$BATCH_FILE" --remote; then
            echo "✅ Batch $i completed successfully"
            sleep 2  # Brief pause between batches
            break
        else
            RETRY_COUNT=$((RETRY_COUNT + 1))
            echo "⚠️ Batch $i failed (attempt $RETRY_COUNT/$MAX_RETRIES)"
            
            if [ $RETRY_COUNT -lt $MAX_RETRIES ]; then
                echo "🔄 Retrying in 5 seconds..."
                sleep 5
            else
                echo "❌ Batch $i failed after $MAX_RETRIES attempts"
                echo "💡 To resume from this batch, run: ./run-batches.sh $i"
                exit 1
            fi
        fi
    done
done

echo "=================================="
echo "🎉 All batches completed successfully!"
echo "📊 Summary: $TOTAL_BATCHES batches processed"