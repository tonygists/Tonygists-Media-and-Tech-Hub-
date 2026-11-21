import React from 'react';

interface CopyrightSignatureSealProps {
  className?: string;
  width?: number | string;
  height?: number | string;
  showBorder?: boolean;
}

export const CopyrightSignatureSeal: React.FC<CopyrightSignatureSealProps> = ({
  className = '',
  width = '100%',
  height = 'auto',
  showBorder = false
}) => {
  return (
    <div className={`copyright-signature-seal-container relative inline-block text-left ${showBorder ? 'p-3 bg-white rounded-2xl border border-slate-200 shadow-md' : ''} ${className}`}>
      <svg
        viewBox="0 0 600 380"
        width={width}
        height={height}
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto max-w-full select-none"
        style={{ display: 'block' }}
      >
        <defs>
          {/* Gold Gradients */}
          <linearGradient id="goldGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f7dc6f" />
            <stop offset="30%" stopColor="#d4ac0d" />
            <stop offset="70%" stopColor="#f1c40f" />
            <stop offset="100%" stopColor="#b7950b" />
          </linearGradient>

          <linearGradient id="goldShieldGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef9e7" />
            <stop offset="50%" stopColor="#f7dc6f" />
            <stop offset="100%" stopColor="#d4ac0d" />
          </linearGradient>

          <linearGradient id="ribbonBlue" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0c1d4a" />
            <stop offset="50%" stopColor="#1a367c" />
            <stop offset="100%" stopColor="#0c1d4a" />
          </linearGradient>

          {/* Text Paths for Curved Seal Text */}
          <path id="sealTopArc" d="M 38 180 A 92 92 0 0 1 222 180" fill="none" />
          <path id="sealBottomArc" d="M 222 180 A 92 92 0 0 1 38 180" fill="none" />
        </defs>

        {/* ================= LEFT SIDE: GOLD & BLUE SEAL ================= */}
        <g id="gold-blue-seal-group">
          {/* Scalloped Gold Starburst Outer Edge */}
          <circle cx="130" cy="180" r="122" fill="url(#goldGradient)" />
          
          {/* Outer Scallop Points (Visual Starburst Rays) */}
          <g fill="#b7950b">
            {[...Array(36)].map((_, i) => {
              const angle = (i * 10 * Math.PI) / 180;
              const cx = 130 + 120 * Math.cos(angle);
              const cy = 180 + 120 * Math.sin(angle);
              return <circle key={i} cx={cx} cy={cy} r="6" fill="url(#goldGradient)" stroke="#9a7d0a" strokeWidth="0.5" />;
            })}
          </g>

          {/* Inner Navy Ring */}
          <circle cx="130" cy="180" r="105" fill="#0c1e4e" stroke="url(#goldGradient)" strokeWidth="3" />
          <circle cx="130" cy="180" r="76" fill="#081436" stroke="url(#goldGradient)" strokeWidth="2" />

          {/* Curved Text on Ring */}
          <text fontSize="11" fontWeight="bold" fontFamily="Arial, sans-serif" letterSpacing="1">
            <textPath href="#sealTopArc" startOffset="50%" textAnchor="middle" fill="#ffffff">
              TONYGISTS COPYRIGHT
            </textPath>
          </text>

          <text fontSize="8.5" fontWeight="bold" fontFamily="Arial, sans-serif" letterSpacing="0.8">
            <textPath href="#sealBottomArc" startOffset="50%" textAnchor="middle" fill="#f7dc6f">
              INTELLECTUAL PROPERTY REGISTRY
            </textPath>
          </text>

          {/* Stars on sides of ring */}
          <g fill="#f1c40f">
            {/* Left 3 stars */}
            <path d="M 36 177 l 2 4 h 4 l -3 3 l 1 4 l -4 -2 l -4 2 l 1 -4 l -3 -3 h 4 z" transform="scale(0.7) translate(12, 60)" />
            <path d="M 36 177 l 2 4 h 4 l -3 3 l 1 4 l -4 -2 l -4 2 l 1 -4 l -3 -3 h 4 z" transform="scale(0.7) translate(12, 80)" />
            <path d="M 36 177 l 2 4 h 4 l -3 3 l 1 4 l -4 -2 l -4 2 l 1 -4 l -3 -3 h 4 z" transform="scale(0.7) translate(12, 100)" />
            
            {/* Right 3 stars */}
            <path d="M 36 177 l 2 4 h 4 l -3 3 l 1 4 l -4 -2 l -4 2 l 1 -4 l -3 -3 h 4 z" transform="scale(0.7) translate(280, 60)" />
            <path d="M 36 177 l 2 4 h 4 l -3 3 l 1 4 l -4 -2 l -4 2 l 1 -4 l -3 -3 h 4 z" transform="scale(0.7) translate(280, 80)" />
            <path d="M 36 177 l 2 4 h 4 l -3 3 l 1 4 l -4 -2 l -4 2 l 1 -4 l -3 -3 h 4 z" transform="scale(0.7) translate(280, 100)" />
          </g>

          {/* Laurel Wreath Flanking Shield */}
          <g fill="none" stroke="#f1c40f" strokeWidth="2" strokeLinecap="round">
            {/* Left branch */}
            <path d="M 85 200 C 70 170, 75 140, 95 125" />
            <path d="M 80 185 Q 70 180 75 175" fill="#f1c40f" />
            <path d="M 75 165 Q 65 160 70 155" fill="#f1c40f" />
            <path d="M 78 145 Q 70 138 78 132" fill="#f1c40f" />
            <path d="M 88 130 Q 82 122 92 120" fill="#f1c40f" />

            {/* Right branch */}
            <path d="M 175 200 C 190 170, 185 140, 165 125" />
            <path d="M 180 185 Q 190 180 185 175" fill="#f1c40f" />
            <path d="M 185 165 Q 195 160 190 155" fill="#f1c40f" />
            <path d="M 182 145 Q 190 138 182 132" fill="#f1c40f" />
            <path d="M 172 130 Q 178 122 168 120" fill="#f1c40f" />
          </g>

          {/* Central Shield */}
          <g id="shield">
            <path
              d="M 130 115 L 160 128 C 160 170, 148 202, 130 215 C 112 202, 100 170, 100 128 Z"
              fill="url(#goldShieldGradient)"
              stroke="#0c1e4e"
              strokeWidth="2.5"
            />

            {/* Top Copyright (C) Symbol in Circle */}
            <circle cx="130" cy="132" r="7" fill="#0c1e4e" stroke="url(#goldGradient)" strokeWidth="1" />
            <text x="130" y="135.5" textAnchor="middle" fill="#f1c40f" fontSize="8" fontWeight="bold" fontFamily="Georgia, serif">
              ©
            </text>

            {/* Big "TG" Initials in Center */}
            <text x="130" y="168" textAnchor="middle" fill="#081436" fontSize="26" fontWeight="900" fontFamily="Georgia, 'Times New Roman', serif" letterSpacing="-1">
              TG
            </text>

            {/* Open Book and Quill Graphic at Shield Bottom */}
            <g transform="translate(108, 174) scale(0.7)">
              {/* Left Page */}
              <path d="M 15 15 Q 22 10, 31 15 L 31 25 Q 22 20, 15 25 Z" fill="#ffffff" stroke="#081436" strokeWidth="1" />
              {/* Right Page */}
              <path d="M 31 15 Q 40 10, 47 15 L 47 25 Q 40 20, 31 25 Z" fill="#ffffff" stroke="#081436" strokeWidth="1" />
              {/* Spine */}
              <line x1="31" y1="15" x2="31" y2="25" stroke="#081436" strokeWidth="1.5" />
              {/* Quill Pen Crossing */}
              <path d="M 45 5 C 38 12, 28 22, 20 28 L 18 30 L 22 28 C 28 22, 38 12, 45 5 Z" fill="#0c1e4e" />
            </g>
          </g>

          {/* Bottom Blue Ribbon */}
          <g id="bottom-ribbon">
            {/* Left Ribbon Tail */}
            <path d="M 15 235 L 55 235 L 45 250 L 55 265 L 15 265 L 25 250 Z" fill="#081436" stroke="url(#goldGradient)" strokeWidth="1.5" />
            {/* Right Ribbon Tail */}
            <path d="M 245 235 L 205 235 L 215 250 L 205 265 L 245 265 L 235 250 Z" fill="#081436" stroke="url(#goldGradient)" strokeWidth="1.5" />
            {/* Main Center Ribbon */}
            <path d="M 25 230 Q 130 240, 235 230 L 240 260 Q 130 270, 20 260 Z" fill="url(#ribbonBlue)" stroke="url(#goldGradient)" strokeWidth="2" />
            {/* Ribbon Text */}
            <path id="ribbonTextArc" d="M 25 248 Q 130 258, 235 248" fill="none" />
            <text fontSize="10" fontWeight="bold" fontFamily="Georgia, serif" letterSpacing="1.5">
              <textPath href="#ribbonTextArc" startOffset="50%" textAnchor="middle" fill="#ffffff">
                PROTECT • REGISTER • OWN
              </textPath>
            </text>
          </g>
        </g>

        {/* ================= RIGHT SIDE: SIGNATURE & SIGNATORY INFO ================= */}
        <g id="signature-text-group" transform="translate(255, 10)">
          
          {/* Cursive Calligraphic Signature "Tonygistscopyright ©" */}
          <g id="calligraphic-signature">
            <text
              x="20"
              y="110"
              fill="#0d2259"
              fontSize="48"
              fontStyle="italic"
              fontWeight="600"
              fontFamily="'Brush Script MT', 'Great Vibes', 'Dancing Script', 'Segoe Script', 'Caveat', cursive, serif"
              letterSpacing="-0.5"
            >
              Tonygistscopyright
            </text>
            <text
              x="305"
              y="75"
              fill="#0d2259"
              fontSize="20"
              fontWeight="bold"
              fontFamily="Georgia, serif"
            >
              ©
            </text>
          </g>

          {/* Blue Horizontal Rule */}
          <line x1="10" y1="128" x2="335" y2="128" stroke="#0d2259" strokeWidth="2.5" strokeLinecap="round" />

          {/* Signatory Text Block */}
          <text x="172" y="156" textAnchor="middle" fill="#0d2259" fontSize="20" fontWeight="900" fontFamily="Georgia, 'Times New Roman', serif" letterSpacing="0.8">
            TONYGISTS COPYRIGHT
          </text>

          <text x="172" y="180" textAnchor="middle" fill="#0d2259" fontSize="18" fontStyle="italic" fontWeight="bold" fontFamily="Georgia, 'Times New Roman', serif">
            Authorized Signatory
          </text>

          <text x="172" y="202" textAnchor="middle" fill="#0d2259" fontSize="15" fontStyle="italic" fontWeight="600" fontFamily="Georgia, 'Times New Roman', serif">
            Copyright Registration & Verification
          </text>

          <text x="172" y="222" textAnchor="middle" fill="#0d2259" fontSize="14" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif">
            — Tonygists Media & Tech Hub —
          </text>

          {/* Bottom Row: QR Code & Verification Tag */}
          <g id="bottom-verification-bar" transform="translate(20, 240)">
            {/* Vector Simulated QR Code Box */}
            <g id="qr-icon-box">
              <rect x="0" y="0" width="46" height="46" fill="#ffffff" stroke="#0d2259" strokeWidth="2" rx="3" />
              {/* QR Pattern elements */}
              <rect x="4" y="4" width="14" height="14" fill="#0d2259" />
              <rect x="7" y="7" width="8" height="8" fill="#ffffff" />
              <rect x="9" y="9" width="4" height="4" fill="#0d2259" />

              <rect x="28" y="4" width="14" height="14" fill="#0d2259" />
              <rect x="31" y="7" width="8" height="8" fill="#ffffff" />
              <rect x="33" y="9" width="4" height="4" fill="#0d2259" />

              <rect x="4" y="28" width="14" height="14" fill="#0d2259" />
              <rect x="7" y="31" width="8" height="8" fill="#ffffff" />
              <rect x="9" y="33" width="4" height="4" fill="#0d2259" />

              <rect x="22" y="22" width="6" height="6" fill="#0d2259" />
              <rect x="30" y="22" width="12" height="4" fill="#0d2259" />
              <rect x="22" y="30" width="4" height="12" fill="#0d2259" />
              <rect x="30" y="30" width="10" height="10" fill="#0d2259" />
            </g>

            {/* Vertical Divider Line */}
            <line x1="60" y1="2" x2="60" y2="44" stroke="#0d2259" strokeWidth="1.5" />

            {/* Official Signature Text Block */}
            <g transform="translate(72, 0)">
              {/* Circle (C) Icon */}
              <circle cx="12" cy="14" r="11" fill="none" stroke="#0d2259" strokeWidth="2" />
              <text x="12" y="18" textAnchor="middle" fill="#0d2259" fontSize="12" fontWeight="bold" fontFamily="Georgia, serif">
                ©
              </text>

              {/* Text lines */}
              <text x="30" y="14" fill="#0d2259" fontSize="14" fontWeight="bold" fontFamily="Georgia, 'Times New Roman', serif">
                Official Signature
              </text>

              <text x="30" y="28" fill="#0d2259" fontSize="11" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif">
                Issued by Tonygistscopyright
              </text>

              <text x="30" y="41" fill="#0d2259" fontSize="11" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif">
                Valid for all registered works.
              </text>
            </g>
          </g>

        </g>
      </svg>
    </div>
  );
};
