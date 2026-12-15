import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Search, FileText, Printer, Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import apiService from "../../services/api";
import { formatMMK, tenderLabel, tenderTypeFromName } from "../../utils/currency";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

function money(n) {
  return `${formatMMK(n, "en")} / ${formatMMK(n, "mm")}`;
}

export default function ReceiptsPage() {
  const { token } = useAuth();
  const { isUnrestricted } = usePermissions();
  const { accountCode } = useParams();
  const { id } = useParams();
  const navigate = useNavigate();
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [search, setSearch] = useState("");
  const [branches, setBranches] = useState([]);
  const [branchFilter, setBranchFilter] = useState("");

  // Owners can narrow receipts to one branch; staff are locked server-side.
  useEffect(() => {
    if (!isUnrestricted) return;
    apiService.getBranches(token)
      .then((res) => {
        const list = res?.branches ?? res?.data ?? (Array.isArray(res) ? res : []);
        setBranches(list.filter((b) => b.is_active !== false && b.is_active !== 0));
      })
      .catch(() => {});
  }, [token, isUnrestricted]);

  useEffect(() => {
    async function fetchReceipts() {
      setLoading(true);
      try {
        const params = { page };
        if (search) params.q = search;
        if (branchFilter) params.branch_id = branchFilter;
        const data = await apiService.getReceipts(token, params);
        setReceipts(data.data || []);
        setLastPage(data.last_page || 1);
      } catch (err) {
        console.error("Failed to load receipts:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchReceipts();
  }, [token, page, search, branchFilter]);

  // If this is the detail page with an ID, show detail view
  if (id) {
    return <ReceiptDetailPage />;
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Receipts</h1>
      </div>

      {/* Search + branch filter */}
      <div className="mb-6 flex items-center gap-3">
        <div className="relative flex-1">
          <Search
            size={18}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-charcoal/40"
          />
          <input
            className="field-input pl-11"
            placeholder="Search receipt number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {isUnrestricted && branches.length > 1 && (
          <select
            className="field-input w-auto"
            value={branchFilter}
            onChange={(e) => { setBranchFilter(e.target.value); setPage(1); }}
            aria-label="Filter by branch"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        )}
      </div>

      {/* Receipts Table */}
      {loading ? (
        <div className="text-center py-12 text-charcoal/50">Loading receipts...</div>
      ) : receipts.length === 0 ? (
        <div className="rounded-card border border-charcoal/10 bg-ivory p-8 text-center">
          <p className="text-charcoal/50">No receipts found</p>
        </div>
      ) : (
        <div className="rounded-card border border-charcoal/10 bg-ivory overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-charcoal/10 bg-warmcream/50">
                <th className="text-left px-4 py-3 text-sm font-semibold text-charcoal">Receipt</th>
                <th className="text-left px-4 py-3 text-sm font-semibold text-charcoal">Date</th>
                <th className="text-right px-4 py-3 text-sm font-semibold text-charcoal">Total</th>
                <th className="text-center px-4 py-3 text-sm font-semibold text-charcoal">Status</th>
                <th className="text-center px-4 py-3 text-sm font-semibold text-charcoal">Actions</th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((receipt) => (
                <tr key={receipt.id} className="border-b border-charcoal/5 hover:bg-charcoal/5">
                  <td className="px-4 py-3">
                    <Link
                      to={`/${accountCode}/v1/sales/receipts/${receipt.id}`}
                      className="font-medium text-olive-dark hover:text-olive"
                    >
                      {receipt.receipt_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-sm text-charcoal/70">
                    {new Date(receipt.issued_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-charcoal">
                    {money(receipt.document_snapshot?.total)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-softlime text-olive-dark">
                      {receipt.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Link
                      to={`/${accountCode}/v1/sales/receipts/${receipt.id}`}
                      className="btn-icon text-charcoal/60 hover:text-olive"
                    >
                      <FileText size={18} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-charcoal/10">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="btn-icon disabled:opacity-50"
            >
              <ChevronLeft size={18} />
            </button>
            <span className="text-sm text-charcoal/60">
              Page {page} of {lastPage}
            </span>
            <button
              onClick={() => setPage(Math.min(lastPage, page + 1))}
              disabled={page === lastPage}
              className="btn-icon disabled:opacity-50"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Receipt Detail Component
function ReceiptDetailPage() {
  const { token } = useAuth();
  const { accountCode } = useParams();
  const { id } = useParams();
  const navigate = useNavigate();
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    async function fetchReceipt() {
      try {
        const data = await apiService.getReceipt(token, id);
        setReceipt(data);
      } catch (err) {
        setError(err.message || "Failed to load receipt");
      } finally {
        setLoading(false);
      }
    }
    fetchReceipt();
  }, [token, id]);

  async function handlePrint() {
    setPrinting(true);
    try {
      await apiService.logReceiptPrint(token, id, "print");
      window.print();
    } catch (err) {
      setError(err.message || "Failed to log print");
    } finally {
      setPrinting(false);
    }
  }

  async function handleReprint() {
    setPrinting(true);
    try {
      await apiService.logReceiptPrint(token, id, "reprint");
      window.print();
    } catch (err) {
      setError(err.message || "Failed to log reprint");
    } finally {
      setPrinting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-charcoal/50">Loading receipt...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-card border border-coral/30 bg-coral/10 p-8 text-center">
        <p className="text-coral">{error}</p>
        <Link to={`/${accountCode}/v1/sales/receipts`} className="btn-secondary mt-4 inline-block">
          Back to Receipts
        </Link>
      </div>
    );
  }

  if (!receipt) {
    return (
      <div className="rounded-card border border-charcoal/10 bg-ivory p-8 text-center">
        <p className="text-charcoal/50">Receipt not found</p>
        <Link to={`/${accountCode}/v1/sales/receipts`} className="btn-secondary mt-4 inline-block">
          Back to Receipts
        </Link>
      </div>
    );
  }

  const snapshot = receipt.document_snapshot;
  const sale = receipt.sale;

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to={`/${accountCode}/v1/sales/receipts`} className="btn-icon">
            <ChevronLeft size={20} />
          </Link>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Receipt Details / ပြေစာအသေးစိတ်</h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handlePrint}
            disabled={printing}
            className="btn-secondary flex items-center gap-2"
          >
            <Printer size={18} />
            {printing ? "Printing..." : "Print / ပရင့်ထုတ်ရန်"}
          </button>
          <button
            onClick={handleReprint}
            disabled={printing}
            className="btn-secondary flex items-center gap-2"
          >
            <Printer size={18} />
            Reprint / ထပ်မံပရင့်ထုတ်ရန်
          </button>
        </div>
      </div>

      {/* Receipt Preview */}
      <div className="rounded-card border border-charcoal/10 bg-white p-8 shadow-sm" id="receipt-print">
        {/* Header */}
        <div className="mb-6 text-center border-b border-charcoal/10 pb-6">
          <h2 className="font-display text-2xl font-bold text-charcoal">SOLVERA RETAIL</h2>
          <p className="text-sm text-charcoal/60 mt-1">SMARTER RETAIL. BETTER BUSINESS. / လက်လီလုပ်ငန်း ပိုမိုကောင်းမွန်စေရန်</p>
          <div className="mt-4">
            <p className="font-semibold text-charcoal">{snapshot.shop.name}</p>
            {snapshot.branch.name && (
              <p className="text-sm text-charcoal/70">Branch / ဆိုင်ခွဲ: {snapshot.branch.name}</p>
            )}
            {snapshot.branch.address && (
              <p className="text-sm text-charcoal/60">{snapshot.branch.address}</p>
            )}
            {snapshot.branch.phone && (
              <p className="text-sm text-charcoal/60">{snapshot.branch.phone}</p>
            )}
          </div>
        </div>

        {/* Transaction Info */}
        <div className="mb-6 grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-charcoal/50">Receipt No. / ပြေစာအမှတ်</p>
            <p className="font-semibold text-charcoal">{receipt.receipt_number}</p>
          </div>
          <div>
            <p className="text-charcoal/50">Sale No. / အရောင်းအမှတ်</p>
            <p className="font-semibold text-charcoal">SAL-{sale.id}</p>
          </div>
          <div>
            <p className="text-charcoal/50">Date / ရက်စွဲ</p>
            <p className="font-semibold text-charcoal">{new Date(snapshot.sale.issued_at).toLocaleString()}</p>
          </div>
          <div>
            <p className="text-charcoal/50">Cashier / ငွေကိုင်</p>
            <p className="font-semibold text-charcoal">{snapshot.sale.cashier}</p>
          </div>
        </div>

        {/* Items */}
        <div className="mb-6">
          <h3 className="font-semibold text-charcoal mb-3">PURCHASE DETAILS / ဝယ်ယူမှုအသေးစိတ်</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-charcoal/10 text-charcoal/60">
                <th className="text-left py-2">Item / ပစ္စည်း</th>
                <th className="text-right py-2">Qty / အရေအတွက်</th>
                <th className="text-right py-2">Total / စုစုပေါင်း</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.items.map((item, idx) => (
                <tr key={idx} className="border-b border-charcoal/5">
                  <td className="py-2">
                    <p className="font-medium text-charcoal">{item.product_name}</p>
                    {item.variant && <p className="text-xs text-charcoal/60">{item.variant}</p>}
                    {item.sku && <p className="text-xs text-charcoal/50">SKU: {item.sku}</p>}
                  </td>
                  <td className="text-right py-2 text-charcoal">{item.quantity} {item.unit}</td>
                  <td className="text-right py-2 text-charcoal">{money(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="mb-6 space-y-2 text-sm">
          <div className="flex justify-between text-charcoal/70">
            <span>Subtotal / စုစုပေါင်းခွဲ</span>
            <span>{money(snapshot.subtotal)}</span>
          </div>
          {snapshot.discount > 0 && (
            <div className="flex justify-between text-coral">
              <span>Discount / လျှော့စျေး</span>
              <span>-{money(snapshot.discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-charcoal/70">
            <span>Tax / အခွန်</span>
            <span>{money(snapshot.tax)}</span>
          </div>
          <div className="flex justify-between border-t border-charcoal/10 pt-2">
            <span className="font-semibold text-charcoal">TOTAL / စုစုပေါင်း</span>
            <span className="font-bold text-charcoal text-lg">{money(snapshot.total)}</span>
          </div>
        </div>

        {/* Payment */}
        <div className="mb-6 border-t border-charcoal/10 pt-4">
          <h3 className="font-semibold text-charcoal mb-3">PAYMENT DETAILS / ငွေပေးချေမှုအသေးစိတ်</h3>
          <div className="space-y-2 text-sm">
            {snapshot.payments?.length > 1 ? (
              snapshot.payments.map((p, i) => (
                <div key={i} className="flex justify-between text-charcoal/70">
                  <span>{`${p.bank_name ? `${p.bank_name} · ` : ""}${tenderLabel(p.tender_type ?? (p.bank_name ? tenderTypeFromName(p.bank_name) : p.method), "en")} / ${tenderLabel(p.tender_type ?? (p.bank_name ? tenderTypeFromName(p.bank_name) : p.method), "mm")}`}</span>
                  <span>{money(p.amount)}</span>
                </div>
              ))
            ) : (
              <div className="flex justify-between text-charcoal/70">
                <span>Payment method / ငွေပေးချေမှုနည်းလမ်း</span>
                <span>{(() => {
                  const p = snapshot.payments?.[0];
                  const type = p?.tender_type ?? (p?.bank_name ? tenderTypeFromName(p.bank_name) : p?.method) ?? snapshot.sale.payment_method ?? "cash";
                  return `${p?.bank_name ? `${p.bank_name} · ` : ""}${tenderLabel(type, "en")} / ${tenderLabel(type, "mm")}`;
                })()}</span>
              </div>
            )}
            <div className="flex justify-between text-charcoal/70">
              <span>Amount received / လက်ခံရရှိငွေ</span>
              <span>{money(snapshot.amount_received)}</span>
            </div>
            {parseFloat(snapshot.change) > 0 && (
              <div className="flex justify-between text-charcoal">
                <span>Change / ပြန်အမ်းငွေ</span>
                <span>{money(snapshot.change)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-charcoal/10 text-center text-sm text-charcoal/60">
          <p className="mb-2">{snapshot.footer} / ကျွန်ုပ်တို့ထံ ဈေးဝယ်ယူမှုအတွက် ကျေးဇူးတင်ပါသည်။</p>
          <p>Please keep your receipt for returns and exchanges. / ပြန်လဲခြင်း သို့မဟုတ် ပြန်အမ်းခြင်းအတွက် ပြေစာကို သိမ်းထားပါ။</p>
          <p className="mt-2 text-xs">Receipt No: {receipt.receipt_number}</p>
        </div>
      </div>

      {/* Print-only styles */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #receipt-print,
          #receipt-print * {
            visibility: visible;
          }
          #receipt-print {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0;
            padding: 20px;
            box-shadow: none;
            border: none;
          }
        }
      `}</style>
    </div>
  );
}
