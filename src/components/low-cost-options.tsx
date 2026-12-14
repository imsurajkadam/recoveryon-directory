import Link from "next/link";
import { MapPin, Phone } from "lucide-react";
import { formatPhone } from "@/lib/phone";
import { providerPath, searchProviders } from "@/lib/providers";

// Free and low-cost treatment in a state. Uses only what the listing records say: the "Low Cost" tag
// and "Cash or self-pay". Nothing here claims a program is free unless its record says so.
export async function LowCostOptions({ stateCode, stateName }: { stateCode: string; stateName: string }) {
  const [lowCost, selfPay] = await Promise.all([
    searchProviders({ state: stateCode, specialty: "Low Cost", pageSize: 6 }).catch(() => null),
    searchProviders({ state: stateCode, insurance: "Cash or self-pay", pageSize: 1, countOnly: true }).catch(() => null),
  ]);
  const lowCostTotal = lowCost?.total || 0;
  const selfPayTotal = selfPay?.total || 0;
  return <section className="section" id="low-cost"><div className="shell content-shell">
    <div className="results-heading"><div>
      <h2>Free and low-cost rehab in {stateName}</h2>
      <p>{lowCostTotal > 0 ? `${lowCostTotal.toLocaleString("en-US")} ${stateName} listings are marked low cost` : `No ${stateName} listings are marked low cost yet`}{selfPayTotal > 0 ? `, and ${selfPayTotal.toLocaleString("en-US")} accept self-pay` : ""}. If you have no insurance, call SAMHSA&apos;s free National Helpline at <a href="tel:18006624357">1-800-662-4357</a> (24/7, confidential) for state-funded programs and sliding-fee clinics, and ask every provider whether it has a sliding fee scale or state-funded openings.</p>
    </div></div>
    {lowCost && lowCost.providers.length > 0 && <div className="provider-location-grid">
      {lowCost.providers.map((provider) => <Link className="provider-location-link" href={providerPath(provider)} key={provider.id} prefetch={false}>
        <MapPin size={18} /><span><strong>{provider.name}</strong><small>{provider.city}, {provider.state}{provider.phone ? <> · <Phone size={12} aria-hidden="true" /> {formatPhone(provider.phone)}</> : null}</small></span>
      </Link>)}
    </div>}
    {lowCostTotal > 6 && <p style={{ marginTop: 16 }}><Link href={`/directory?state=${stateCode}&specialty=${encodeURIComponent("Low Cost")}`} prefetch={false}>See all {lowCostTotal.toLocaleString("en-US")} low-cost listings in {stateName}</Link></p>}
  </div></section>;
}
