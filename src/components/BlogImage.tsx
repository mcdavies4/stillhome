"use client";

import { useState } from "react";

// Shows a blog picture, and hides it instead of showing a broken image if the file is missing.
export default function BlogImage({
  slug,
  alt,
  className,
  loading,
}: {
  slug: string;
  alt: string;
  className: string;
  loading: "eager" | "lazy";
}) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <img
      src={`/blog/${slug}.webp`}
      alt={alt}
      width={1200}
      height={630}
      loading={loading}
      className={className}
      onError={() => setBroken(true)}
    />
  );
}
