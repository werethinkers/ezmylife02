// Adapted from 21st.dev: Responsive Masonry Layout — https://21st.dev/@preetsuthar17/components/responsive-masonry-layout
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import React from "react";

interface MasonryProps {
  children: React.ReactNode[];
  className?: string;
}

const Masonry = ({ children, className = "" }: MasonryProps) => {
  return (
    <div
      className={`
        columns-1 
        sm:columns-2 
        md:columns-3 
        lg:columns-4 
        xl:columns-5 
        gap-4 
        space-y-4 
        ${className}
      `}
    >
      {children.map((child, index) => (
        <div key={index} className="break-inside-avoid mb-4">
          {child}
        </div>
      ))}
    </div>
  );
};

export {Masonry};
