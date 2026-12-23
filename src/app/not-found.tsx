import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <BrandMark size="lg" />
      <div className="mt-6 w-full max-w-[420px] rounded-[16px] glass-panel-strong p-7">
        <p className="font-mono text-[12px] text-signal">404</p>
        <h1 className="mt-2 text-[22px] font-medium tracking-[-0.02em] text-studio-text">
          Page not found
        </h1>
        <p className="mt-2 text-[14px] text-studio-secondary">
          That room or page does not exist or may have been moved.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-10 items-center justify-center rounded-[9px] bg-studio-text px-5 text-[13.5px] font-medium text-studio-deep"
        >
          Back to MeetAt
        </Link>
      </div>
    </div>
  );
}
