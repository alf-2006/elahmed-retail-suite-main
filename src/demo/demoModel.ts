export type DemoProduct = {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
};

export type DemoSale = {
  id: string;
  productName: string;
  total: number;
  payment: 'نقدي' | 'بطاقة';
  time: string;
};

export type DemoState = {
  products: DemoProduct[];
  cart: string[];
  sales: DemoSale[];
};

const SAMPLE_PRODUCTS: DemoProduct[] = [
  { id: 'phone', name: 'هاتف GLEAM X1', category: 'هواتف', price: 12490, stock: 8 },
  { id: 'charger', name: 'شاحن سريع 25W', category: 'إكسسوارات', price: 390, stock: 21 },
  { id: 'case', name: 'جراب حماية شفاف', category: 'إكسسوارات', price: 180, stock: 14 },
  { id: 'earbuds', name: 'سماعة لاسلكية', category: 'إكسسوارات', price: 1290, stock: 6 },
];

const SAMPLE_SALES: DemoSale[] = [
  { id: 'DEMO-0002', productName: 'شاحن سريع 25W', total: 390, payment: 'نقدي', time: 'منذ 8 دقائق' },
  { id: 'DEMO-0001', productName: 'جراب حماية شفاف', total: 180, payment: 'بطاقة', time: 'منذ 24 دقيقة' },
];

/** Creates a fresh, isolated demo snapshot. It never reads or writes browser storage. */
export function createDemoState(): DemoState {
  return {
    products: SAMPLE_PRODUCTS.map((product) => ({ ...product })),
    cart: [],
    sales: SAMPLE_SALES.map((sale) => ({ ...sale })),
  };
}

/** Returns a new demo snapshot rather than mutating an existing or live-shop object. */
export function resetDemoState(): DemoState {
  return createDemoState();
}

export function demoCartTotal(state: DemoState): number {
  return state.cart.reduce((total, productId) => {
    const product = state.products.find((item) => item.id === productId);
    return total + (product?.price ?? 0);
  }, 0);
}

export function addDemoProduct(state: DemoState, productId: string): DemoState {
  const product = state.products.find((item) => item.id === productId);
  const reserved = state.cart.filter((id) => id === productId).length;
  if (!product || !Number.isInteger(product.stock) || product.stock <= reserved) return state;
  return { ...state, cart: [...state.cart, productId] };
}

export function checkoutDemo(state: DemoState, payment: DemoSale['payment'] = 'نقدي'): DemoState {
  if (state.cart.length === 0) return state;
  const firstProduct = state.products.find((item) => item.id === state.cart[0]);
  if (!firstProduct) return state;
  const quantityById = state.cart.reduce<Record<string, number>>((counts, productId) => {
    counts[productId] = (counts[productId] ?? 0) + 1;
    return counts;
  }, {});
  // Validate the entire cart against current stock before any invoice or deduction.
  // Repeated lines must share one stock allowance; never hide overselling by clamping.
  for (const [productId, quantity] of Object.entries(quantityById)) {
    const product = state.products.find((item) => item.id === productId);
    if (!product || !Number.isInteger(product.stock) || quantity > product.stock) return state;
  }
  const products = state.products.map((product) => ({
    ...product,
    stock: product.stock - (quantityById[product.id] ?? 0),
  }));
  const sale: DemoSale = {
    id: `DEMO-${String(state.sales.length + 1).padStart(4, '0')}`,
    productName: state.cart.length === 1 ? firstProduct.name : `${firstProduct.name} + ${state.cart.length - 1}`,
    total: demoCartTotal(state),
    payment,
    time: 'الآن',
  };
  return { products, cart: [], sales: [sale, ...state.sales] };
}
