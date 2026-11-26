import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Spinner } from "../../components/ui";
import { useAuth } from "../../contexts/AuthContext";
import { errorMessage } from "../../services/api";

export default function Login() {
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/admin";

  if (user?.is_staff) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const u = await login(username, password);
      if (!u.is_staff) setError("This account does not have administrator access.");
      else nav(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-8">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-900 font-bold text-white">X</span>
        <h1 className="mt-5 text-xl font-semibold">Sign in to Store Admin</h1>
        <p className="mt-1 text-sm text-gray-500">Administrators only.</p>
        <div className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="u">Username</label>
            <input id="u" className="input" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" />
          </div>
          <div>
            <label className="label" htmlFor="p">Password</label>
            <input id="p" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </div>
        </div>
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button className="btn-primary mt-6 w-full" disabled={busy}>
          {busy && <Spinner className="h-4 w-4 text-white" />} Sign in
        </button>
        <Link to="/" className="mt-4 block text-center text-sm text-gray-500 hover:text-gray-900">← Back to store</Link>
      </form>
    </div>
  );
}
