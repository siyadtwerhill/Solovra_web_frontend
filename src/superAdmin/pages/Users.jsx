import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import apiService from "../../services/api";
import ShoppilotLoader from "../../components/ShoppilotLoader";

const FILTERS = [
  { id: "all", label: "All Users" },
  { id: "shop_owner", label: "Shop Admins" },
  { id: "staff", label: "System Users" },
];

const roleLabels = {
  shop_owner: "Shop Admin",
  staff: "Staff",
  superadmin: "System User",
};

export default function UsersPage() {
  const { token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedFilter = searchParams.get("type");
  const filter = FILTERS.some((item) => item.id === requestedFilter) ? requestedFilter : "all";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [counts, setCounts] = useState({ all: 0, shop_owner: 0, staff: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function changeFilter(nextFilter) {
    setPage(1);
    setSearchParams(nextFilter === "all" ? {} : { type: nextFilter }, { replace: true });
  }

  useEffect(() => {
    let cancelled = false;
    const timeout = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const params = { page };
        if (filter !== "all") params.role = filter;
        if (search) params.search = search;
        const data = await apiService.getAdminUsers(token, params);
        if (cancelled) return;
        const paginator = data.users;
        setUsers(paginator?.data ?? []);
        setMeta({
          current_page: paginator?.current_page ?? 1,
          last_page: paginator?.last_page ?? 1,
          total: paginator?.total ?? 0,
        });
        if (data.counts) setCounts(data.counts);
      } catch (err) {
        if (!cancelled) setError(err.message || "Couldn't load users.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, search ? 300 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [token, filter, search, page]);

  const title = filter === "shop_owner" ? "Shop Admins" : filter === "staff" ? "System Users" : "All Users";
  const firstLoad = loading && users.length === 0;

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-charcoal">{title}</h1>
        <p className="text-sm text-charcoal/60">Manage and review accounts on the platform</p>
      </div>

      <div className="card mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <nav className="inline-flex flex-wrap rounded-full bg-warmcream p-1" aria-label="User categories">
          {FILTERS.map((item) => {
            const selected = filter === item.id;
            const count = item.id === "all" ? counts.all : counts[item.id];
            return (
              <button key={item.id} type="button" onClick={() => changeFilter(item.id)} aria-pressed={selected}
                className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  selected ? "bg-white text-charcoal shadow-sm" : "text-charcoal/60 hover:text-charcoal"
                }`}>
                {item.label}
                <span className={`rounded-full px-2 py-0.5 text-xs ${
                  selected ? "bg-softlime/40 text-olive-dark" : "bg-charcoal/5 text-charcoal/50"
                }`}>
                  {count ?? 0}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="relative w-full md:max-w-sm">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-charcoal/40" />
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            placeholder="Search name, email, or shop" className="field-input pl-10" />
        </div>
      </div>

      {error && <p className="mb-4 rounded-card bg-coral/10 p-4 text-sm text-coral">{error}</p>}

      <div className="card !p-0 overflow-hidden">
        {firstLoad ? (
          <div className="flex justify-center py-16"><ShoppilotLoader size={48} label="Loading users..." /></div>
        ) : users.length === 0 ? (
          <p className="p-6 text-center text-sm text-charcoal/50">No users found.</p>
        ) : (
          <>
            <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-50" : ""}`}>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/50">
                  <tr>
                    <th className="px-6 py-3 font-medium">Name</th>
                    <th className="px-6 py-3 font-medium">Username</th>
                    <th className="px-6 py-3 font-medium">Email</th>
                    {filter === "all" && <th className="px-6 py-3 font-medium">Role</th>}
                    <th className="px-6 py-3 font-medium">Shop</th>
                    <th className="px-6 py-3 font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal/10">
                  {users.map((user) => (
                    <tr key={user.id} className="hover:bg-warmcream">
                      <td className="px-6 py-4 font-medium text-charcoal">{user.name}</td>
                      <td className="px-6 py-4 text-charcoal/70">{user.username || "—"}</td>
                      <td className="px-6 py-4 text-charcoal/70">{user.email}</td>
                      {filter === "all" && <td className="px-6 py-4 text-charcoal/70">{roleLabels[user.role] ?? user.role}</td>}
                      <td className="px-6 py-4 text-charcoal/70">
                        {user.shop_owner?.shop_name ?? user.staff?.shop_owner?.shop_name ?? "—"}
                      </td>
                      <td className="px-6 py-4 text-charcoal/60">
                        {user.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {meta.last_page > 1 && (
              <div className="flex items-center justify-between border-t border-charcoal/10 px-6 py-3 text-sm text-charcoal/60">
                <span>Page {meta.current_page} of {meta.last_page} · {meta.total} users</span>
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary inline-flex items-center px-2 py-1.5"
                    disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)} aria-label="Previous page">
                    <ChevronLeft size={16} />
                  </button>
                  <button type="button" className="btn-secondary inline-flex items-center px-2 py-1.5"
                    disabled={page >= meta.last_page || loading} onClick={() => setPage((current) => current + 1)} aria-label="Next page">
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
