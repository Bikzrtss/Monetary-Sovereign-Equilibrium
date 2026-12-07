/**
 * Emblem resmi Monetary Sovereign Equilibrium / SIRKUIT RUPIAH,
 * divektorisasi presisi dari logo yang diunggah pengguna:
 * - Lingkaran luar emas berdaulat (#C8AD75)
 * - Garis sumbu ekuilibrium vertikal putus-putus (#C8AD75)
 * - Kurva lemniskat tertutup aliran modal/umpan balik (#93D9B8)
 * - Inti titik ekuilibrium pusat (#C8AD75)
 */
export default function BrandLogo({ size = 28, className = '', framed = false, animated = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {framed ? <rect width="100" height="100" rx="16" fill="#0A1916" /> : null}
      <circle cx="50" cy="50" r="40" stroke="#C8AD75" strokeWidth="2.3" />
      <line
        x1="50"
        y1="10"
        x2="50"
        y2="90"
        stroke="#C8AD75"
        strokeWidth="2.1"
        strokeDasharray="4.5 5.5"
        strokeLinecap="round"
      />
      <path
        d="M 10 50 C 20 21, 38 18, 50 50 C 62 82, 80 79, 90 50 C 80 21, 62 18, 50 50 C 38 82, 20 79, 10 50 Z"
        stroke="#93D9B8"
        strokeWidth="2.8"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {animated ? (
        <path
          d="M 10 50 C 20 21, 38 18, 50 50 C 62 82, 80 79, 90 50 C 80 21, 62 18, 50 50 C 38 82, 20 79, 10 50 Z"
          stroke="#00F5A0"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="dash-pulse"
          opacity="0.75"
        />
      ) : null}
      <circle cx="50" cy="50" r="6" fill="#C8AD75" />
    </svg>
  );
}
