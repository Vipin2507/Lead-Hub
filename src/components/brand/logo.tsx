import Image from "next/image";

export function Logo({ collapsed = false }: { collapsed?: boolean }) {
  if (collapsed) {
    return (
      <Image
        src="/brand/mark.png"
        alt="Optivexa"
        width={32}
        height={32}
        priority
      />
    );
  }

  return (
    <span className="inline-flex items-center">
      <Image
        src="/brand/logo-light.png"
        alt="Optivexa"
        width={148}
        height={35}
        className="h-[35px] w-auto dark:hidden"
        priority
      />
      <Image
        src="/brand/logo-dark.png"
        alt=""
        width={156}
        height={37}
        className="hidden h-[35px] w-auto dark:block"
        priority
      />
    </span>
  );
}
