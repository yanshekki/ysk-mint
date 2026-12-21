import { useEffect, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider, useAccount } from "wagmi";
import { RainbowKitProvider, darkTheme, lightTheme } from "@rainbow-me/rainbowkit";
import "@rainbow-me/rainbowkit/styles.css";
import { cacheDropAccountRam, cacheInvalidateAccount, cacheReady } from "../lib/defi/cache.ts";
import { useResolvedTheme } from "../lib/userSettings.ts";
import { wagmiConfig } from "../lib/wagmi.ts";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const rkLight = lightTheme({
  accentColor: "#2563eb",
  accentColorForeground: "#ffffff",
  borderRadius: "none",
  overlayBlur: "small",
});

const rkDark = darkTheme({
  accentColor: "#2563eb",
  accentColorForeground: "#ffffff",
  borderRadius: "none",
  overlayBlur: "small",
});

function CacheAccountGate({ children }: { children: ReactNode }) {
  const { address } = useAccount();
  const prev = useRef(address);
  useEffect(() => {
    void cacheReady();
  }, []);
  useEffect(() => {
    const was = prev.current;
    if (was && was !== address) {
      cacheInvalidateAccount(was);
      cacheDropAccountRam();
    }
    if (!address && was) cacheDropAccountRam();
    prev.current = address;
  }, [address]);
  return children;
}

export function WalletProviders({ children }: { children: ReactNode }) {
  const resolved = useResolvedTheme();
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={resolved === "dark" ? rkDark : rkLight}>
          <CacheAccountGate>{children}</CacheAccountGate>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
