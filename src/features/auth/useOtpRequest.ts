import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { authApi, type OtpSent } from './api';

/**
 * Sends a one-time code and tracks the resend countdown. The server enforces
 * the real cooldown and hourly limits; the countdown only mirrors them.
 */
export function useOtpRequest(purpose: 'login' | 'register') {
  const [sent, setSent] = useState<{ data: OtpSent; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!sent) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sent]);

  const mutation = useMutation({
    mutationFn: (phone: string) => authApi.sendOtp({ phone, purpose }),
    onSuccess: (data) => {
      const at = Date.now();
      setSent({ data, at });
      setNow(at);
    },
  });

  const resendIn = sent ? Math.max(0, Math.ceil(sent.data.resend_in - (now - sent.at) / 1000)) : 0;

  return {
    sent: sent?.data ?? null,
    resendIn,
    send: mutation.mutate,
    sending: mutation.isPending,
    error: mutation.error,
    reset: () => {
      setSent(null);
      mutation.reset();
    },
  };
}
