import {act, fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach, afterEach, describe, expect, it, vi} from 'vitest';
import LicenseGate from '@/components/license/LicenseGate';
import POS from '@/pages/POS';
import {CartProvider} from '@/contexts/CartContext';
import type {LicenseState} from '@/domain/licensing';
import {STORAGE_KEYS} from '@/config';
const mocks = vi.hoisted(() => ({read:vi.fn(), activate:vi.fn()}));
vi.mock('@/data/licenseData',()=>({getLicenseState:mocks.read, activateWithKey:mocks.activate, getCurrentMachineId:()=> 'temporary-test-machine'}));
vi.mock('@/hooks/use-toast',()=>({toast:vi.fn(), useToast:()=>({toast:vi.fn()})}));
vi.mock('@/contexts/ThemeContext',()=>({useTheme:()=>({theme:'light',toggleTheme:vi.fn()})}));
vi.mock('@/repositories/productRepository',()=>({getAllInventoryProducts:()=>[]}));
vi.mock('@/services/productService',()=>({searchProducts:()=>[]}));
vi.mock('@/data/categoriesData',()=>({loadCats:()=>[]}));
vi.mock('@/components/pos/POSProductGrid',()=>({default:()=>null}));
vi.mock('@/components/pos/TransferTab',()=>({default:()=>null}));
vi.mock('@/components/pos/HeldInvoicesPanel',()=>({default:()=>null}));
type MockCustomer = {id:string;name:string};
type MockCheckoutProps = {selectedCustomer:MockCustomer;invoiceDiscount:number|string;cart:unknown;onClearCart:()=>void};
vi.mock('@/components/pos/CustomerSelector',()=>({default:({selected,onChange}:{selected:MockCustomer;onChange:(customer:MockCustomer)=>void})=><button onClick={()=>onChange({id:'temporary-customer',name:'عميل مسودة'})}>{selected.name}</button>}));
// Only checkout rendering is mocked. POS and CartProvider are the production implementations.
vi.mock('@/components/pos/CheckoutSidebar',()=>({default:(props:MockCheckoutProps)=><div data-testid="draft"><span data-testid="customer">{props.selectedCustomer.id}</span><span data-testid="discount">{props.invoiceDiscount}</span><span data-testid="cart">{JSON.stringify(props.cart)}</span><button onClick={props.onClearCart}>مسح اختبار</button></div>}));
const decision = (overrides:Partial<LicenseState>={}):LicenseState=>({status:'trial',daysLeft:5,trialEndsAt:'2026-12-07T09:00:00Z',licenseKey:null,clockRolledBack:false,...overrides});
function mount(){return render(<MemoryRouter><CartProvider><LicenseGate><POS/></LicenseGate></CartProvider></MemoryRouter>);}
function refresh(state:LicenseState){mocks.read.mockReturnValue(state);act(()=>vi.advanceTimersByTime(60000));}
describe('PR243 draft survives license unmount',()=>{
 beforeEach(()=>{vi.useFakeTimers();vi.clearAllMocks();localStorage.clear();mocks.read.mockReturnValue(decision());localStorage.setItem(STORAGE_KEYS.CURRENT_CART,JSON.stringify([{product:{id:'temporary-product',name:'صنف',sellingPrice:200,costPrice:100,quantity:5},qty:2,lineDiscount:10}]));localStorage.setItem('gx_invoice_discount','20');});
 afterEach(()=>vi.useRealTimers());
 it('retains exact customer/cart/discount on anomaly and valid resume, but unmounts POS while blocked',()=>{
  mount();fireEvent.click(screen.getByRole('button',{name:'عميل نقدي'}));
  const cart=screen.getByTestId('cart').textContent;
  refresh(decision({clockRolledBack:true}));expect(screen.queryByTestId('draft')).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'عميل مسودة'})).not.toBeInTheDocument();
  refresh(decision({clockRolledBack:true}));expect(screen.queryByTestId('draft')).not.toBeInTheDocument();
  refresh(decision({daysLeft:4}));expect(screen.getByTestId('customer')).toHaveTextContent(/^temporary-customer$/);expect(screen.getByTestId('discount')).toHaveTextContent(/^20$/);expect(screen.getByTestId('cart').textContent).toBe(cart);
 });
 it('retains draft on expired -> approved activation response, with no real activation key',()=>{
  mount();fireEvent.click(screen.getByRole('button',{name:'عميل نقدي'}));refresh(decision({status:'expired',daysLeft:0}));expect(screen.queryByTestId('draft')).not.toBeInTheDocument();
  mocks.activate.mockReturnValue(decision({status:'active',daysLeft:Infinity}));fireEvent.change(screen.getByLabelText('مفتاح التفعيل'),{target:{value:'fixture-approved-response'}});fireEvent.click(screen.getByRole('button',{name:'تفعيل النسخة'}));
  expect(screen.getByTestId('customer')).toHaveTextContent(/^temporary-customer$/);expect(screen.getByTestId('discount')).toHaveTextContent(/^20$/);
 });
 it('does not promise correction always resumes trial and tells user to preserve store data',()=>{
  mocks.read.mockReturnValue(decision({clockRolledBack:true}));mount();expect(screen.getByRole('alert')).toHaveTextContent('لا يضمن');expect(screen.getByRole('alert')).toHaveTextContent('تواصل مع الدعم');expect(screen.getByRole('alert')).toHaveTextContent('لا تحذف بيانات المتجر');
 });
 it('clears the customer with an explicitly cleared draft',()=>{
  mount();fireEvent.click(screen.getByRole('button',{name:'عميل نقدي'}));fireEvent.click(screen.getByRole('button',{name:'مسح اختبار'}));expect(screen.getByTestId('customer')).toHaveTextContent(/^__cash__$/);expect(screen.getByTestId('discount')).toHaveTextContent(/^0$/);expect(screen.getByTestId('cart')).toHaveTextContent(/^\[\]$/);
 });
});
