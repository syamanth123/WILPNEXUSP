import { motion } from "framer-motion";
import { pageVariants, pageTransition } from "@/lib/design-system/animations";

interface PageWrapperProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Wraps every page with a consistent enter/exit animation.
 * Use this at the top level of each page component.
 */
export const PageWrapper = ({ children, className }: PageWrapperProps) => (
  <motion.div
    variants={pageVariants}
    initial="initial"
    animate="animate"
    exit="exit"
    transition={pageTransition}
    className={className ?? "h-full"}
  >
    {children}
  </motion.div>
);

export default PageWrapper;
