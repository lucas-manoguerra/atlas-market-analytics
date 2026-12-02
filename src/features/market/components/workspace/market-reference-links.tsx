import type { MarketInstrument } from "@/features/market/domain/market.types";
import { buildMarketReferenceLinks } from "@/features/market/domain/market-reference-links";
import { ExternalLink } from "lucide-react";

interface MarketReferenceLinksProps {
  instrument: MarketInstrument;
}

export function MarketReferenceLinks({ instrument }: MarketReferenceLinksProps) {
  const links = buildMarketReferenceLinks(instrument);
  if (links.length === 0) return null;

  return (
    <div className="market-reference-links" aria-label="External market reference pages">
      <span>REFERENCE PAGES · NOT DATA FEEDS</span>
      <div>
        {links.map((link) => (
          <a key={link.id} href={link.href} target="_blank" rel="noopener noreferrer">
            {link.label} <ExternalLink size={10} aria-hidden="true" />
          </a>
        ))}
      </div>
    </div>
  );
}
