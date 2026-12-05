import { forwardRef } from "react";
import { motion } from "motion/react";

export const ContainerScroll = forwardRef(function ContainerScroll(
  { children, className = "", style, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={`relative w-full ${className}`}
      style={{ perspective: "1000px", ...style }}
      {...props}
    >
      {children}
    </div>
  );
});

export function CardSticky({
  index,
  incrementY = 10,
  incrementZ = 10,
  children,
  className = "",
  style,
  ...props
}) {
  return (
    <motion.div
      layout="position"
      style={{
        top: index * incrementY,
        zIndex: index * incrementZ,
        backfaceVisibility: "hidden",
        ...style,
      }}
      className={`sticky ${className}`}
      {...props}
    >
      {children}
    </motion.div>
  );
}
