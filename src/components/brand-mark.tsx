import Image from "next/image";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  className?: string;
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
};

export function BrandMark({
  className,
  showWordmark = true,
  size = "md",
}: BrandMarkProps) {
  const dim =
    size === "lg"
      ? "h-12 w-12"
      : size === "sm"
      ? "h-8 w-8"
      : "h-10 w-10 sm:h-11 sm:w-11";
  const px = size === "lg" ? 48 : size === "sm" ? 32 : 44;

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <Image
        src="/logo.png"
        alt="MeetAt"
        width={px}
        height={px}
        className={cn(dim, "shrink-0 object-contain")}
        priority
      />
      {showWordmark && (
        <span className="text-[18px] font-semibold tracking-[-0.025em] text-studio-text">
          MeetAt
        </span>
      )}
    </span>
  );
}
