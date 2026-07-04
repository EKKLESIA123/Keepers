/**
 * "วงกลมดินสอไข" (grease pencil circle) — เครื่องหมายเลือกรูปแบบที่ช่างภาพฟิล์ม
 * วงบน contact sheet จริง: เส้นมือวาดไม่เป๊ะ วงไม่ปิดสนิท ปลายเส้นเกยกัน
 * หนาบางไม่สม่ำเสมอ และเอียงต่างกันเล็กน้อยในแต่ละรูป (ผ่าน prop tilt)
 */

interface GreaseMarkProps {
  className?: string;
  /** องศาการหมุน ให้แต่ละวงเอียงไม่ซ้ำกันเหมือนวาดมือจริง */
  tilt?: number;
}

/** วงกลมสำหรับครอบการ์ดรูป */
export function GreaseCircle({ className, tilt = 0 }: GreaseMarkProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="none"
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      {/* เส้นหลัก: วงเกือบครบรอบ ปลายไม่ชนกันพอดี */}
      <path
        d="M55 9
           C 76 7, 93 22, 92 46
           C 91 72, 72 92, 47 91
           C 22 90, 7 71, 8 46
           C 9 23, 28 10, 50 10"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.2"
        strokeLinecap="round"
        opacity="0.92"
      />
      {/* เส้นทับปลาย: จังหวะลากซ้ำตอนจบวง ทำให้เส้นดูหนาไม่เท่ากัน */}
      <path
        d="M46 10 C 62 7, 78 13, 87 27"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
        opacity="0.8"
      />
    </svg>
  );
}

/** วงรีแนวนอนสำหรับวงรอบข้อความ/โลโก้ */
export function GreaseEllipse({ className, tilt = -2 }: GreaseMarkProps) {
  return (
    <svg
      viewBox="0 0 220 90"
      className={className}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="none"
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      <path
        d="M118 10
           C 172 7, 210 21, 208 44
           C 206 69, 162 83, 106 81
           C 52 79, 12 66, 13 43
           C 14 22, 56 11, 104 11"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.6"
        strokeLinecap="round"
        opacity="0.92"
      />
      <path
        d="M100 11 C 128 7, 160 10, 184 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.8"
      />
    </svg>
  );
}
