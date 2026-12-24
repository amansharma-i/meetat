"use client";

import { useState } from "react";
import { cn, getInitials } from "@/lib/utils";

type UserAvatarProps = {
  name: string;
  src?: string | null;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  speaking?: boolean;
  className?: string;
};

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "h-7 w-7 text-[10.5px]",
  sm: "h-9 w-9 text-[12px]",
  md: "h-11 w-11 text-[14px]",
  lg: "h-16 w-16 text-[18px]",
  xl: "h-20 w-20 text-[22px]",
};

export function UserAvatar({
  name,
  src,
  color = "#171d29",
  size = "sm",
  speaking = false,
  className,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src && failedSrc !== src);

  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full select-none transition-transform duration-200",
        SIZE_CLASSES[size],
        speaking &&
          "ring-2 ring-signal ring-offset-2 ring-offset-studio-deep -translate-y-0.5 scale-[1.06] shadow-[0_6px_18px_rgba(45,212,191,0.35)]",
        className
      )}
      style={showImage ? undefined : { backgroundColor: color }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src!}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src!)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        <span className="font-medium text-white shadow-inner">
          {getInitials(name)}
        </span>
      )}
    </div>
  );
}
