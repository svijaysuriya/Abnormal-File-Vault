#!/bin/bash

echo "=========================================="
echo "Edge Cases Testing"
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
    rm -f /tmp/edge_case_*.txt
    
    # Clean database
    ALL_REFS=$(curl -s "http://localhost:8000/api/file-references/" | python3 -c "
import sys, json
data = json.load(sys.stdin)
for ref in data:
    print(ref['id'])
")
    
    for ref_id in $ALL_REFS; do
        curl -s -X DELETE "http://localhost:8000/api/file-references/${ref_id}/" > /dev/null
    done
    
    echo "✅ Cleanup complete"
}

# Trap to ensure cleanup on exit
trap cleanup EXIT

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Edge Case 1: Same Name, Different Content${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo ""

# Create two files with same name but different content
echo "Content A - $(date)" > /tmp/edge_case_same_name.txt
FILE_A_SIZE=$(stat -f%z /tmp/edge_case_same_name.txt 2>/dev/null || stat -c%s /tmp/edge_case_same_name.txt 2>/dev/null)

echo "Uploading file A (same_name.txt with content A)..."
UPLOAD_A=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/edge_case_same_name.txt" \
  -F "uploaded_by=user_a@test.com")

REF_A=$(echo "$UPLOAD_A" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
HASH_A=$(echo "$UPLOAD_A" | python3 -c "import sys, json; print(json.load(sys.stdin)['file_hash'])")
IS_DUP_A=$(echo "$UPLOAD_A" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")

echo "  Reference ID: $REF_A"
echo "  File Hash: $HASH_A"
echo "  Is Duplicate: $IS_DUP_A"
echo ""

check_result "File A should NOT be duplicate" "False" "$IS_DUP_A"

# Now create a different file with the same name
sleep 1
echo "Content B - DIFFERENT - $(date)" > /tmp/edge_case_same_name.txt
FILE_B_SIZE=$(stat -f%z /tmp/edge_case_same_name.txt 2>/dev/null || stat -c%s /tmp/edge_case_same_name.txt 2>/dev/null)

echo "Uploading file B (same_name.txt with DIFFERENT content)..."
UPLOAD_B=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/edge_case_same_name.txt" \
  -F "uploaded_by=user_b@test.com")

REF_B=$(echo "$UPLOAD_B" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
HASH_B=$(echo "$UPLOAD_B" | python3 -c "import sys, json; print(json.load(sys.stdin)['file_hash'])")
IS_DUP_B=$(echo "$UPLOAD_B" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")

echo "  Reference ID: $REF_B"
echo "  File Hash: $HASH_B"
echo "  Is Duplicate: $IS_DUP_B"
echo ""

check_result "File B should NOT be duplicate (different content)" "False" "$IS_DUP_B"

# Verify hashes are different
if [ "$HASH_A" != "$HASH_B" ]; then
    echo -e "${GREEN}✅ PASS${NC}: Hashes are different for different content"
    ((TESTS_PASSED++))
else
    echo -e "${RED}❌ FAIL${NC}: Hashes should be different"
    echo "   Hash A: $HASH_A"
    echo "   Hash B: $HASH_B"
    ((TESTS_FAILED++))
fi

# Verify both files exist in storage
STATS=$(curl -s http://localhost:8000/api/files/storage-stats/)
TOTAL_FILES=$(echo "$STATS" | python3 -c "import sys, json; print(json.load(sys.stdin)['total_files'])")

echo "Total unique files in storage: $TOTAL_FILES"
check_result "Should have 2 unique files" "2" "$TOTAL_FILES"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Edge Case 2: Different Name, Same Content${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo ""

# Create a file with specific content
echo "Shared content for deduplication test" > /tmp/edge_case_file1.txt

echo "Uploading file1.txt..."
UPLOAD_1=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/edge_case_file1.txt" \
  -F "uploaded_by=user_c@test.com")

REF_1=$(echo "$UPLOAD_1" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
HASH_1=$(echo "$UPLOAD_1" | python3 -c "import sys, json; print(json.load(sys.stdin)['file_hash'])")
IS_DUP_1=$(echo "$UPLOAD_1" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")
FILENAME_1=$(echo "$UPLOAD_1" | python3 -c "import sys, json; print(json.load(sys.stdin)['original_filename'])")

echo "  Filename: $FILENAME_1"
echo "  Reference ID: $REF_1"
echo "  File Hash: $HASH_1"
echo "  Is Duplicate: $IS_DUP_1"
echo ""

check_result "File1 should NOT be duplicate" "False" "$IS_DUP_1"

# Copy the same content to a different filename
cp /tmp/edge_case_file1.txt /tmp/edge_case_file2.txt

echo "Uploading file2.txt (DIFFERENT name, SAME content)..."
UPLOAD_2=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/edge_case_file2.txt" \
  -F "uploaded_by=user_d@test.com")

REF_2=$(echo "$UPLOAD_2" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
HASH_2=$(echo "$UPLOAD_2" | python3 -c "import sys, json; print(json.load(sys.stdin)['file_hash'])")
IS_DUP_2=$(echo "$UPLOAD_2" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")
SPACE_SAVED_2=$(echo "$UPLOAD_2" | python3 -c "import sys, json; print(json.load(sys.stdin).get('space_saved', 0))")
FILENAME_2=$(echo "$UPLOAD_2" | python3 -c "import sys, json; print(json.load(sys.stdin)['original_filename'])")

echo "  Filename: $FILENAME_2"
echo "  Reference ID: $REF_2"
echo "  File Hash: $HASH_2"
echo "  Is Duplicate: $IS_DUP_2"
echo "  Space Saved: $SPACE_SAVED_2 bytes"
echo ""

check_result "File2 SHOULD be duplicate (same content)" "True" "$IS_DUP_2"

# Verify hashes are the same
if [ "$HASH_1" == "$HASH_2" ]; then
    echo -e "${GREEN}✅ PASS${NC}: Hashes are identical for same content"
    ((TESTS_PASSED++))
else
    echo -e "${RED}❌ FAIL${NC}: Hashes should be identical"
    echo "   Hash 1: $HASH_1"
    echo "   Hash 2: $HASH_2"
    ((TESTS_FAILED++))
fi

# Verify user sees their own filename
USER_C_FILES=$(curl -s "http://localhost:8000/api/file-references/?uploaded_by=user_c@test.com")
USER_C_FILENAME=$(echo "$USER_C_FILES" | python3 -c "import sys, json; data=json.load(sys.stdin); print(data[0]['uploaded_filename'] if data else 'NONE')")

USER_D_FILES=$(curl -s "http://localhost:8000/api/file-references/?uploaded_by=user_d@test.com")
USER_D_FILENAME=$(echo "$USER_D_FILES" | python3 -c "import sys, json; data=json.load(sys.stdin); print(data[0]['uploaded_filename'] if data else 'NONE')")

echo "User C sees filename: $USER_C_FILENAME"
echo "User D sees filename: $USER_D_FILENAME"
echo ""

check_result "User C should see 'edge_case_file1.txt'" "edge_case_file1.txt" "$USER_C_FILENAME"
check_result "User D should see 'edge_case_file2.txt'" "edge_case_file2.txt" "$USER_D_FILENAME"

echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}Edge Case 3: Empty File${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo ""

# Create an empty file
touch /tmp/edge_case_empty.txt

echo "Uploading empty file..."
UPLOAD_EMPTY=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/edge_case_empty.txt" \
  -F "uploaded_by=user_e@test.com")

REF_EMPTY=$(echo "$UPLOAD_EMPTY" | python3 -c "import sys, json; print(json.load(sys.stdin)['reference_id'])")
SIZE_EMPTY=$(echo "$UPLOAD_EMPTY" | python3 -c "import sys, json; print(json.load(sys.stdin)['size'])")
IS_DUP_EMPTY=$(echo "$UPLOAD_EMPTY" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")

echo "  Reference ID: $REF_EMPTY"
echo "  File Size: $SIZE_EMPTY bytes"
echo "  Is Duplicate: $IS_DUP_EMPTY"
echo ""

check_result "Empty file should NOT be duplicate" "False" "$IS_DUP_EMPTY"
check_result "Empty file size should be 0" "0" "$SIZE_EMPTY"

# Upload another empty file
echo "Uploading another empty file..."
UPLOAD_EMPTY2=$(curl -s -X POST http://localhost:8000/api/files/ \
  -F "file=@/tmp/edge_case_empty.txt" \
  -F "uploaded_by=user_f@test.com")

IS_DUP_EMPTY2=$(echo "$UPLOAD_EMPTY2" | python3 -c "import sys, json; print(json.load(sys.stdin)['is_duplicate'])")

echo "  Is Duplicate: $IS_DUP_EMPTY2"
echo ""

check_result "Second empty file SHOULD be duplicate" "True" "$IS_DUP_EMPTY2"

echo ""
echo "=========================================="
echo -e "${GREEN}Test Summary${NC}"
echo "=========================================="
echo -e "Tests Passed: ${GREEN}${TESTS_PASSED}${NC}"
echo -e "Tests Failed: ${RED}${TESTS_FAILED}${NC}"
echo "=========================================="

if [ $TESTS_FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All edge case tests PASSED!${NC} 🎉"
    exit 0
else
    echo -e "${RED}❌ Some tests FAILED!${NC}"
    exit 1
fi

