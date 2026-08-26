export const workloads = {
  sequential: {
    name: 'Sequential Array Traversal',
    code: `// Sequential read of a large array
int N = 256;
int arr[N];
int sum = 0;

for (int i = 0; i < N; i++) {
    sum += arr[i]; // Memory Access
}`,
    // Maps each memory access back to a source line index
    // Line 8 is the "sum += arr[i]" line (0-indexed)
    generateWithTrace: () => {
      let accesses = [];
      const baseAddress = 0x1000;
      for (let i = 0; i < 256; i++) {
        accesses.push({ address: baseAddress + (i * 4), codeLine: 8 });
      }
      return accesses;
    }
  },
  'matrix-unoptimized': {
    name: 'Matrix Multiplication (Unoptimized i-j-k)',
    code: `// Unoptimized Matrix Multiplication
int N = 16;
int A[N][N], B[N][N], C[N][N];

for (int i = 0; i < N; i++) {
    for (int j = 0; j < N; j++) {
        for (int k = 0; k < N; k++) {
            // Each iteration: read C[i][j], read A[i][k], read B[k][j], write C[i][j]
            C[i][j] += A[i][k] * B[k][j];
        }
    }
}`,
    generateWithTrace: () => {
      let accesses = [];
      const N = 16;
      const baseA = 0x1000;
      const baseB = 0x2000;
      const baseC = 0x3000;
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          for (let k = 0; k < N; k++) {
            // Line 8 is "C[i][j] += A[i][k] * B[k][j];"
            accesses.push({ address: baseC + (i * N + j) * 4, codeLine: 8, op: 'READ C[i][j]' });
            accesses.push({ address: baseA + (i * N + k) * 4, codeLine: 8, op: 'READ A[i][k]' });
            accesses.push({ address: baseB + (k * N + j) * 4, codeLine: 8, op: 'READ B[k][j]' });
            accesses.push({ address: baseC + (i * N + j) * 4, codeLine: 8, op: 'WRITE C[i][j]' });
          }
        }
      }
      return accesses;
    }
  },
  'matrix-tiled': {
    name: 'Matrix Multiplication (Tiled/Blocked)',
    code: `// Tiled Matrix Multiplication (Block Size = 4)
int N = 16, B = 4;
int A[N][N], B_mat[N][N], C[N][N];

for (int ii = 0; ii < N; ii += B)
  for (int jj = 0; jj < N; jj += B)
    for (int kk = 0; kk < N; kk += B)
      for (int i = ii; i < ii + B; i++)
        for (int j = jj; j < jj + B; j++)
          for (int k = kk; k < kk + B; k++)
            C[i][j] += A[i][k] * B_mat[k][j];`,
    generateWithTrace: () => {
      let accesses = [];
      const N = 16;
      const B = 4;
      const baseA = 0x1000;
      const baseB = 0x2000;
      const baseC = 0x3000;
      for (let ii = 0; ii < N; ii += B) {
        for (let jj = 0; jj < N; jj += B) {
          for (let kk = 0; kk < N; kk += B) {
            for (let i = ii; i < ii + B; i++) {
              for (let j = jj; j < jj + B; j++) {
                for (let k = kk; k < kk + B; k++) {
                  accesses.push({ address: baseC + (i * N + j) * 4, codeLine: 10, op: 'READ C' });
                  accesses.push({ address: baseA + (i * N + k) * 4, codeLine: 10, op: 'READ A' });
                  accesses.push({ address: baseB + (k * N + j) * 4, codeLine: 10, op: 'READ B' });
                  accesses.push({ address: baseC + (i * N + j) * 4, codeLine: 10, op: 'WRITE C' });
                }
              }
            }
          }
        }
      }
      return accesses;
    }
  },
  'image-blur': {
    name: 'Image Processing (3x3 Blur Filter)',
    code: `// 2D Stencil (3x3 Blur Filter)
int W = 32, H = 32;
int img[W][H], out[W][H];

for (int y = 1; y < H - 1; y++) {
    for (int x = 1; x < W - 1; x++) {
        // 9-point stencil read from img
        int sum = img[x-1][y-1] + img[x][y-1] + img[x+1][y-1]
                + img[x-1][y]   + img[x][y]   + img[x+1][y]
                + img[x-1][y+1] + img[x][y+1] + img[x+1][y+1];
        out[x][y] = sum / 9;
    }
}`,
    generateWithTrace: () => {
      let accesses = [];
      const W = 32, H = 32;
      const baseImg = 0x10000;
      const baseOut = 0x20000;
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          // 9 reads from img (lines 7-9)
          const neighbors = [[-1,-1],[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1],[1,1]];
          neighbors.forEach(([dx, dy]) => {
            accesses.push({ address: baseImg + ((y+dy) * W + (x+dx)) * 4, codeLine: 7, op: `READ img[${x+dx}][${y+dy}]` });
          });
          // 1 write to out (line 10)
          accesses.push({ address: baseOut + (y * W + x) * 4, codeLine: 10, op: `WRITE out[${x}][${y}]` });
        }
      }
      return accesses;
    }
  },
  'linked-list': {
    name: 'Linked List Traversal (Pointer Chasing)',
    code: `// Pointer Chasing — worst case for caches
struct Node { int val; Node* next; };

Node* curr = head;
int sum = 0;

while (curr != NULL) {
    sum += curr->val;     // read val field
    curr = curr->next;    // read next pointer (chase)
}`,
    generateWithTrace: () => {
      let accesses = [];
      // Simulate 64 nodes scattered 1KB apart in memory
      let ptr = 0x1000;
      for (let i = 0; i < 64; i++) {
        accesses.push({ address: ptr, codeLine: 7, op: `READ node[${i}].val` });
        accesses.push({ address: ptr + 4, codeLine: 8, op: `READ node[${i}].next` });
        ptr += 0x400; // 1KB stride to thrash cache
      }
      return accesses;
    }
  },
  'custom': {
    name: 'Custom Address Trace',
    code: `// User-provided memory addresses
// Paste hex or decimal addresses below.
// You can also upload a .txt file.`,
    generateWithTrace: () => {
      return [];
    }
  }
};
