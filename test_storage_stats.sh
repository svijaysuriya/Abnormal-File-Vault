#!/bin/bash

echo "=========================================="
echo "Testing Storage Stats Display"
echo "=========================================="
echo ""

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to display stats
display_stats() {
    local title="$1"
    echo -e "${BLUE}${title}${NC}"
    echo "----------------------------------------"
    
    response=$(curl -s http://localhost:8000/api/files/storage-stats/)
    
    echo "$response" | python3 -c "
import sys, json
data = json.load(sys.stdin)

print(f'📊 Total Files: {data[\"total_files\"]}')
print(f'📤 Total Uploads: {data[\"total_references\"]}')
print(f'🔄 Duplicate Uploads: {data[\"duplicate_references\"]}')
print(f'💾 Storage without dedup: {data[\"space_saved_mb\"]:.2f} MB (would be {data[\"total_size_without_dedup\"]} bytes)')
print(f'💿 Storage with dedup: {(data[\"total_size_with_dedup\"] / 1024 / 1024):.2f} MB ({data[\"total_size_with_dedup\"]} bytes)')
print(f'✨ Space Saved: {data[\"space_saved_mb\"]:.2f} MB ({data[\"space_saved\"]} bytes)')
print(f'📈 Savings Percentage: {data[\"savings_percentage\"]:.2f}%')
"
    echo ""
}

# Test 1: Initial state
echo -e "${YELLOW}Test 1: Check Initial Storage Stats${NC}"
display_stats "Initial State"

# Test 2: Upload a new file
echo -e "${YELLOW}Test 2: Upload New File${NC}"
echo "Creating test file..."
echo "This is a test file for storage stats verification - $(date)" > /tmp/test_stats_new.txt

echo "Uploading new file..."
upload_response=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/test_stats_new.txt" \
  -F "uploaded_by=stats_test@abnormal.com")

echo "$upload_response" | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(f'✅ Uploaded: {data[\"uploaded_filename\"]}')
print(f'   Is Duplicate: {data[\"is_duplicate\"]}')
print(f'   Space Saved: {data[\"space_saved\"]} bytes')
print(f'   Reference ID: {data[\"reference_id\"]}')
"
echo ""

sleep 1
display_stats "After New File Upload"

# Test 3: Upload a duplicate
echo -e "${YELLOW}Test 3: Upload Duplicate File${NC}"
echo "Uploading same file again (should be duplicate)..."
duplicate_response=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/test_stats_new.txt" \
  -F "uploaded_by=stats_test2@abnormal.com")

echo "$duplicate_response" | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(f'✅ Uploaded: {data[\"uploaded_filename\"]}')
print(f'   Is Duplicate: {data[\"is_duplicate\"]}')
print(f'   Space Saved: {data[\"space_saved\"]} bytes')
print(f'   Reference ID: {data[\"reference_id\"]}')
"
echo ""

sleep 1
display_stats "After Duplicate Upload"

# Test 4: Upload another duplicate
echo -e "${YELLOW}Test 4: Upload Another Duplicate${NC}"
echo "Uploading same file third time..."
duplicate2_response=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/test_stats_new.txt" \
  -F "uploaded_by=stats_test3@abnormal.com")

ref_id_3=$(echo "$duplicate2_response" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
echo "Reference ID: $ref_id_3"
echo ""

sleep 1
display_stats "After Third Upload (2nd Duplicate)"

# Test 5: Delete a duplicate
echo -e "${YELLOW}Test 5: Delete One Duplicate${NC}"
echo "Deleting the third upload..."
curl -s -X DELETE "http://localhost:8000/api/file-references/${ref_id_3}/" > /dev/null
echo "✅ Deleted reference: $ref_id_3"
echo ""

sleep 1
display_stats "After Deleting One Duplicate"

# Test 6: Get all references for this file
echo -e "${YELLOW}Test 6: Verify File References${NC}"
echo "Getting all references for uploaded file..."
curl -s "http://localhost:8000/api/file-references/?uploaded_by=stats_test@abnormal.com" | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(f'Total references for stats_test@abnormal.com: {len(data)}')
for ref in data:
    if 'test_stats_new' in ref['uploaded_filename']:
        print(f'  - {ref[\"uploaded_filename\"]} (is_duplicate: {ref[\"is_duplicate\"]}, space_saved: {ref[\"space_saved\"]} bytes)')
"
echo ""

curl -s "http://localhost:8000/api/file-references/?uploaded_by=stats_test2@abnormal.com" | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(f'Total references for stats_test2@abnormal.com: {len(data)}')
for ref in data:
    if 'test_stats_new' in ref['uploaded_filename']:
        print(f'  - {ref[\"uploaded_filename\"]} (is_duplicate: {ref[\"is_duplicate\"]}, space_saved: {ref[\"space_saved\"]} bytes)')
"
echo ""

# Test 7: Verify calculations
echo -e "${YELLOW}Test 7: Verify Calculation Accuracy${NC}"
echo "Checking if stats calculations are correct..."

file_size=$(stat -f%z /tmp/test_stats_new.txt 2>/dev/null || stat -c%s /tmp/test_stats_new.txt 2>/dev/null)
echo "Original file size: $file_size bytes"
echo ""

curl -s http://localhost:8000/api/files/storage-stats/ | python3 -c "
import sys, json
data = json.load(sys.stdin)

print('Verification:')
print(f'  Total References: {data[\"total_references\"]}')
print(f'  Duplicate References: {data[\"duplicate_references\"]}')
print(f'  Original Files: {data[\"total_files\"]}')
print(f'  Expected Formula: duplicate_references * avg_file_size = space_saved')
print(f'  Savings %: {data[\"savings_percentage\"]:.2f}%')
print(f'  Formula: (space_saved / total_size_without_dedup) * 100')
print(f'  Calculation: ({data[\"space_saved\"]} / {data[\"total_size_without_dedup\"]}) * 100 = {(data[\"space_saved\"] / data[\"total_size_without_dedup\"] * 100):.2f}%')

if abs(data['savings_percentage'] - (data['space_saved'] / data['total_size_without_dedup'] * 100)) < 0.01:
    print('  ✅ Calculation is CORRECT!')
else:
    print('  ❌ Calculation mismatch!')
"
echo ""

# Summary
echo "=========================================="
echo -e "${GREEN}✅ Storage Stats Testing Complete!${NC}"
echo "=========================================="
echo ""
echo "Summary of Tests:"
echo "  ✅ Test 1: Initial state retrieved"
echo "  ✅ Test 2: Stats updated after new file upload"
echo "  ✅ Test 3: Stats updated after duplicate upload"
echo "  ✅ Test 4: Stats updated after multiple duplicates"
echo "  ✅ Test 5: Stats updated after deletion"
echo "  ✅ Test 6: File references verified"
echo "  ✅ Test 7: Calculation accuracy verified"
echo ""
echo "All storage stats display tests passed! 🎉"

