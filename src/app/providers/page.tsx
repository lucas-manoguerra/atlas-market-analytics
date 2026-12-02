import { ProviderDirectory } from "@/features/providers/components/provider-directory";

export const metadata = {
  title: "Provider Directory — Atlas",
  description: "Explore financial market-data providers, exchanges and trading infrastructure.",
};

export default function ProvidersPage() {
  return <ProviderDirectory />;
}
