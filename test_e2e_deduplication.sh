#!/bin/bash

echo "=========================================="
echo "End-to-End Deduplication Flow Test"
echo "=========================================="
echo ""

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Test counters
TESTS_PASSED=0
TESTS_FAILED=0

# Function to check test result
check_result() {
    local test_name="$1"
    local expected="$2"
    local actual="$3"
    
    if [ "$expected" == "$actual" ]; then
        echo -e "${GREEN}✅ PASS${NC}: $test_name"
        ((TESTS_PASSED++))
        return 0
    else
        echo -e "${RED}❌ FAIL${NC}: $test_name"
        echo "   Expected: $expected"
        echo "   Actual: $actual"
        ((TESTS_FAILED++))
        return 1
    fi
}

# Clean up function
cleanup() {
    echo ""
    echo -e "${YELLOW}Cleaning up test files...${NC}"
    rm -f /tmp/e2e_test_*.txt
    echo "✅ Cleanup complete"
}

# Trap to ensure cleanup on exit
trap cleanup EXIT

echo -e "${YELLOW}Cleaning database before tests...${NC}"
echo "Deleting all test files from previous runs..."

# Get all file references and delete them
ALL_REFS=$(curl -s "http://localhost:8000/api/file-references/" | python3 -c "
import sys, json
data = json.load(sys.stdin)
for ref in data:
    print(ref['id'])
")

for ref_id in $ALL_REFS; do
    curl -s -X DELETE "http://localhost:8000/api/file-references/${ref_id}/" > /dev/null
done

echo "✅ Database cleaned"
echo ""

echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Test 1: Upload First File (Original)${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"

# Create test file
echo "This is test content for E2E testing - $(date)" > /tmp/e2e_test_file1.txt
FILE_SIZE=$(stat -f%z /tmp/e2e_test_file1.txt 2>/dev/null || stat -c%s /tmp/e2e_test_file1.txt 2>/dev/null)

echo "Created test file: /tmp/e2e_test_file1.txt (${FILE_SIZE} bytes)"

# Upload first file
UPLOAD1=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/e2e_test_file1.txt" \
  -F "uploaded_by=alice@abnormal.com")

REF_ID_1=$(echo "$UPLOAD1" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
IS_DUP_1=$(echo "$UPLOAD1" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")
SPACE_SAVED_1=$(echo "$UPLOAD1" | python3 -c "import sys, json; print(json.load(sys.stdin).get('space_saved', 0))")

echo "Upload 1 Response:"
echo "  Reference ID: $REF_ID_1"
echo "  Is Duplicate: $IS_DUP_1"
echo "  Space Saved: $SPACE_SAVED_1 bytes"
echo ""

check_result "First upload should NOT be duplicate" "False" "$IS_DUP_1"
check_result "First upload should save 0 bytes" "0" "$SPACE_SAVED_1"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Test 2: Upload Same File (Duplicate)${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"

# Upload same file again
UPLOAD2=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/e2e_test_file1.txt" \
  -F "uploaded_by=bob@abnormal.com")

REF_ID_2=$(echo "$UPLOAD2" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
IS_DUP_2=$(echo "$UPLOAD2" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")
SPACE_SAVED_2=$(echo "$UPLOAD2" | python3 -c "import sys, json; print(json.load(sys.stdin)['space_saved'])")

echo "Upload 2 Response:"
echo "  Reference ID: $REF_ID_2"
echo "  Is Duplicate: $IS_DUP_2"
echo "  Space Saved: $SPACE_SAVED_2 bytes"
echo ""

check_result "Second upload SHOULD be duplicate" "True" "$IS_DUP_2"
check_result "Second upload should save file size bytes" "$FILE_SIZE" "$SPACE_SAVED_2"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Test 3: Upload Third Copy (Duplicate)${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"

# Upload same file third time
UPLOAD3=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/e2e_test_file1.txt" \
  -F "uploaded_by=charlie@abnormal.com")

REF_ID_3=$(echo "$UPLOAD3" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
IS_DUP_3=$(echo "$UPLOAD3" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")
SPACE_SAVED_3=$(echo "$UPLOAD3" | python3 -c "import sys, json; print(json.load(sys.stdin)['space_saved'])")

echo "Upload 3 Response:"
echo "  Reference ID: $REF_ID_3"
echo "  Is Duplicate: $IS_DUP_3"
echo "  Space Saved: $SPACE_SAVED_3 bytes"
echo ""

check_result "Third upload SHOULD be duplicate" "True" "$IS_DUP_3"
check_result "Third upload should save file size bytes" "$FILE_SIZE" "$SPACE_SAVED_3"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Test 4: Verify Storage Statistics${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"

STATS=$(curl -s http://localhost:8000/api/files/storage-stats/)

TOTAL_FILES=$(echo "$STATS" | python3 -c "import sys, json; print(json.load(sys.stdin)['total_files'])")
TOTAL_REFS=$(echo "$STATS" | python3 -c "import sys, json; print(json.load(sys.stdin)['total_references'])")
DUP_REFS=$(echo "$STATS" | python3 -c "import sys, json; print(json.load(sys.stdin)['duplicate_references'])")
SPACE_SAVED=$(echo "$STATS" | python3 -c "import sys, json; print(json.load(sys.stdin)['space_saved'])")

echo "Storage Statistics:"
echo "  Total Files: $TOTAL_FILES"
echo "  Total References: $TOTAL_REFS"
echo "  Duplicate References: $DUP_REFS"
echo "  Space Saved: $SPACE_SAVED bytes"
echo ""

EXPECTED_SPACE_SAVED=$((FILE_SIZE * 2))
check_result "Space saved should be 2x file size" "$EXPECTED_SPACE_SAVED" "$SPACE_SAVED"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Test 5: Verify File References${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"

# Check Alice's files
ALICE_FILES=$(curl -s "http://localhost:8000/api/file-references/?uploaded_by=alice@abnormal.com")
ALICE_COUNT=$(echo "$ALICE_FILES" | python3 -c "import sys, json; data=json.load(sys.stdin); print(len(data))")

echo "Alice's uploads: $ALICE_COUNT"
check_result "Alice should have 1 upload" "1" "$ALICE_COUNT"

# Check Bob's files
BOB_FILES=$(curl -s "http://localhost:8000/api/file-references/?uploaded_by=bob@abnormal.com")
BOB_COUNT=$(echo "$BOB_FILES" | python3 -c "import sys, json; data=json.load(sys.stdin); print(len(data))")

echo "Bob's uploads: $BOB_COUNT"
check_result "Bob should have 1 upload" "1" "$BOB_COUNT"

# Check Charlie's files
CHARLIE_FILES=$(curl -s "http://localhost:8000/api/file-references/?uploaded_by=charlie@abnormal.com")
CHARLIE_COUNT=$(echo "$CHARLIE_FILES" | python3 -c "import sys, json; data=json.load(sys.stdin); print(len(data))")

echo "Charlie's uploads: $CHARLIE_COUNT"
check_result "Charlie should have 1 upload" "1" "$CHARLIE_COUNT"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Test 6: Delete Original Upload${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"

echo "Deleting Alice's upload (original)..."
curl -s -X DELETE "http://localhost:8000/api/file-references/${REF_ID_1}/" > /dev/null

sleep 1

# Check if Bob's upload was promoted
BOB_FILE=$(curl -s "http://localhost:8000/api/file-references/?uploaded_by=bob@abnormal.com" | python3 -c "
import sys, json
data = json.load(sys.stdin)
if data:
    print(f\"{data[0]['is_duplicate']}|{data[0]['space_saved']}\")
")

BOB_IS_DUP=$(echo "$BOB_FILE" | cut -d'|' -f1)
BOB_SPACE_SAVED=$(echo "$BOB_FILE" | cut -d'|' -f2)

echo "Bob's file after deletion:"
echo "  Is Duplicate: $BOB_IS_DUP"
echo "  Space Saved: $BOB_SPACE_SAVED bytes"
echo ""

check_result "Bob's upload should be promoted to original" "False" "$BOB_IS_DUP"
check_result "Bob's upload should now save 0 bytes" "0" "$BOB_SPACE_SAVED"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Test 7: Verify Stats After Deletion${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"

STATS_AFTER=$(curl -s http://localhost:8000/api/files/storage-stats/)

TOTAL_REFS_AFTER=$(echo "$STATS_AFTER" | python3 -c "import sys, json; print(json.load(sys.stdin)['total_references'])")
DUP_REFS_AFTER=$(echo "$STATS_AFTER" | python3 -c "import sys, json; print(json.load(sys.stdin)['duplicate_references'])")
SPACE_SAVED_AFTER=$(echo "$STATS_AFTER" | python3 -c "import sys, json; print(json.load(sys.stdin)['space_saved'])")

echo "Storage Statistics After Deletion:"
echo "  Total References: $TOTAL_REFS_AFTER"
echo "  Duplicate References: $DUP_REFS_AFTER"
echo "  Space Saved: $SPACE_SAVED_AFTER bytes"
echo ""

EXPECTED_SPACE_SAVED_AFTER=$FILE_SIZE
check_result "Space saved should be 1x file size after deletion" "$EXPECTED_SPACE_SAVED_AFTER" "$SPACE_SAVED_AFTER"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Test 8: Delete All References${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"

echo "Deleting Bob's upload..."
curl -s -X DELETE "http://localhost:8000/api/file-references/${REF_ID_2}/" > /dev/null

echo "Deleting Charlie's upload..."
curl -s -X DELETE "http://localhost:8000/api/file-references/${REF_ID_3}/" > /dev/null

sleep 1

# Verify physical file was deleted
STATS_FINAL=$(curl -s http://localhost:8000/api/files/storage-stats/)
TOTAL_FILES_FINAL=$(echo "$STATS_FINAL" | python3 -c "import sys, json; print(json.load(sys.stdin)['total_files'])")

echo "Total files after deleting all references: $TOTAL_FILES_FINAL"
echo ""

echo ""
echo "=========================================="
echo -e "${GREEN}Test Summary${NC}"
echo "=========================================="
echo -e "Tests Passed: ${GREEN}${TESTS_PASSED}${NC}"
echo -e "Tests Failed: ${RED}${TESTS_FAILED}${NC}"
echo "=========================================="

if [ $TESTS_FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All E2E tests PASSED!${NC} 🎉"
    exit 0
else
    echo -e "${RED}❌ Some tests FAILED!${NC}"
    exit 1
fi

