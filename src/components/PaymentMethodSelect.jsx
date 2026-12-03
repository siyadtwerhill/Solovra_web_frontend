const LEGACY = { bank_transfer: "Bank transfer", mobile_wallet: "Mobile wallet" };

/** Cash, then each saved bank/wallet account, then Card. onChange gets { payment_method, bank_account_id }. */
export default function PaymentMethodSelect({ method, accountId, accounts = [], branchId, disabled, onChange, className = "field-input" }) {
  const usable = accounts.filter((a) =>
    (a.is_active || String(a.id) === String(accountId)) &&
    (!a.branch_id || !branchId || String(a.branch_id) === String(branchId)));
  const hasAccounts = usable.length > 0;
  const legacy = !accountId && LEGACY[method] && hasAccounts; // old record with no account chosen
  const value = accountId ? `a:${accountId}` : method;

  function pick(v) {
    if (v.startsWith("a:")) {
      const a = accounts.find((x) => String(x.id) === v.slice(2));
      onChange({ payment_method: a?.account_type === "mobile_wallet" ? "mobile_wallet" : "bank_transfer", bank_account_id: v.slice(2) });
    } else {
      onChange({ payment_method: v, bank_account_id: "" });
    }
  }

  return (
    <select className={className} disabled={disabled} value={value} onChange={(e) => pick(e.target.value)}>
      <option value="cash">Cash</option>
      {usable.map((a) => (
        <option key={a.id} value={`a:${a.id}`}>
          {a.bank_name} · {a.account_name} · {a.number_masked}{a.is_active ? "" : " (archived)"}
        </option>
      ))}
      {!hasAccounts && <><option value="bank_transfer">Bank transfer</option><option value="mobile_wallet">Mobile wallet</option></>}
      {legacy && <option value={method}>{LEGACY[method]} (no account)</option>}
      <option value="card">Card</option>
    </select>
  );
}
