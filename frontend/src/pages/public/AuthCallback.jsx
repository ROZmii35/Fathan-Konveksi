import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, homeFor } from '../../auth.jsx';
import { Loading } from '../../ui.jsx';

// Setelah login OIDC, server sudah memasang refresh cookie. Halaman ini menukarnya dengan access token.
export default function AuthCallback() {
  const { finishSso } = useAuth();
  const nav = useNavigate();
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    finishSso().then((u) => nav(u ? homeFor(u) : '/masuk?error=Login%20gagal', { replace: true }));
  }, [finishSso, nav]);
  return <div className="page-center"><Loading label="Menyelesaikan login..." /></div>;
}
