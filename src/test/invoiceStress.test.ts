// ============================================================
// INVOICE STRESS TEST
// Tests invoice generation under extreme load
// Run: npx vitest run src/test/invoiceStress.test.ts
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock crypto for Node environment
const mockRandomValues = (arr: Uint8Array) => {
  for (let i = 0; i < arr.length; i++) {
    arr[i] = Math.floor(Math.random() * 256);
  }
};

// Setup global crypto if missing
if (typeof crypto === 'undefined' || !crypto.getRandomValues) {
  (globalThis as { crypto?: { getRandomValues: (arr: Uint8Array) => void } }).crypto = {
    getRandomValues: mockRandomValues,
  };
}

// Import after mocking
import { generateInvoiceNumber } from '@/services/saleService';

describe('Invoice System Stress Tests', () => {
  beforeEach(() => {
    // Reset environment
    vi.restoreAllMocks();
  });

  // ─────────────────────────────────────────
  // TEST 1: Generate 10,000 invoices rapidly
  // ─────────────────────────────────────────
  it('should generate 10,000 invoices without collision', () => {
    const invoices = new Set<string>();
    const startTime = performance.now();

    for (let i = 0; i < 10000; i++) {
      const invoice = generateInvoiceNumber();
      invoices.add(invoice);
    }

    const duration = performance.now() - startTime;

    expect(invoices.size).toBe(10000); // No duplicates!
    
    console.log(`[Invoice Stress] 10,000 invoices in ${duration.toFixed(2)}ms`);
    console.log(`[Invoice Stress] Rate: ${(10000 / (duration / 1000)).toFixed(0)}/sec`);
  });

  // ─────────────────────────────────────────
  // TEST 2: Format validation
  // ─────────────────────────────────────────
  it('should generate valid invoice format', () => {
    const invoice = generateInvoiceNumber();
    
    // Format: <prefix><sequence> — الافتراضي ACC-000001
    const regex = /^ACC-\d{6}$/;
    expect(regex.test(invoice)).toBe(true);
    
    console.log(`[Invoice] Sample: ${invoice}`);
  });

  // ─────────────────────────────────────────
  // TEST 3: Sequential numbering stays ordered
  // ─────────────────────────────────────────
  it('should keep sequential numbers increasing', () => {
    const numbers: string[] = [];
    for (let i = 0; i < 50; i++) {
      numbers.push(generateInvoiceNumber());
    }
    const sequences = numbers.map((value) => Number.parseInt(value.replace(/\D/g, ''), 10));
    for (let i = 1; i < sequences.length; i++) {
      expect(sequences[i]).toBe(sequences[i - 1] + 1);
    }
  });
  // ─────────────────────────────────────────
  // TEST 4: Padding is respected
  // ─────────────────────────────────────────
  it('should pad numbers to the configured width', () => {
    localStorage.setItem('gx_invoice_settings', JSON.stringify({ sales: { prefix: 'T-', padding: 8 } }));
    const invoice = generateInvoiceNumber();
    expect(invoice.startsWith('T-')).toBe(true);
    expect(invoice.replace('T-', '')).toHaveLength(8);
    localStorage.removeItem('gx_invoice_settings');
  });

  // ─────────────────────────────────────────
  // TEST 5: Ordering verification
  // ─────────────────────────────────────────
  it('should maintain ordering (later invoices > earlier)', () => {
    const invoices: string[] = [];
    
    // Generate batch with slight delays
    for (let i = 0; i < 100; i++) {
      invoices.push(generateInvoiceNumber());
    }

    // Each should be greater than previous (lexicographically)
    let ordered = true;
    for (let i = 1; i < invoices.length; i++) {
      if (invoices[i] <= invoices[i - 1]) {
        ordered = false;
        break;
      }
    }

    expect(ordered).toBe(true);
    console.log(`[Invoice] Ordering verified: ✅`);
  });
});

// ═══════════════════════════════════════════════════════════════════
// TEST RESULTS INTERPRETATION
// ═══════════════════════════════════════════════════════════════
// 
// Expected outcomes:
// ✅ TEST 1: 10,000 unique invoices in <1000ms (fast!)
// ✅ TEST 2: Format matches regex exactly
// ✅ TEST 3: Multiple timestamps (millisecond precision + random suffix)
// ✅ TEST 4: No random suffix collisions
// ✅ TEST 5: All invoices ordered correctly
// 
// If any test fails:
// - Collision: Check random generation (crypto.getRandomValues)
// - Ordering: Check timestamp generation
// - Slow: Consider batch generation if needed
//