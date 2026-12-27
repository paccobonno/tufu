/** Pièce « DH » qui tourne et étincelles : le bouton « Estimer le prix » attire l'œil ; elle accélère pendant le calcul. */
export default function EstimateIcon({ busy }: { busy: boolean }) {
  return (
    <svg className={`esti${busy ? ' on' : ''}`} viewBox="0 0 28 28" width="26" height="26" aria-hidden="true">
      <g className="coin"><circle cx="13" cy="15" r="9.5" fill="#fba118" /><circle cx="13" cy="15" r="7" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.2" /><text x="13" y="18.2" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0b1a3c">DH</text></g>
      <path className="s1" d="M23.5 2l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" fill="#2f80ff" /><path className="s2" d="M4 3.5l.6 1.6 1.6.6-1.6.6L4 7.9l-.6-1.6-1.6-.6 1.6-.6z" fill="#2f80ff" />
    </svg>
  )
}
