import React, { useState } from 'react';

/**
 * A button that chooses files. The browser's own field stays hidden; the
 * button given by `children` opens it, so it looks and works like any other
 * (keyboard included). The same file can be chosen twice in a row.
 */
export function FilePick({ accept, multiple, label, onFiles, children }: {
  accept: string;
  multiple?: boolean;
  /** What the hidden field is for, for screen readers and tests. */
  label?: string;
  onFiles: (files: File[]) => void;
  children: (open: () => void) => React.ReactNode;
}) {
  const [field, setField] = useState<HTMLInputElement | null>(null);
  return (
    <>
      {children(() => field?.click())}
      <input
        ref={setField}
        type="file"
        accept={accept}
        multiple={multiple}
        aria-label={label}
        hidden
        onChange={event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}
