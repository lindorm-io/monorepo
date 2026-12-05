export type FromRealRootOptions = {
  file: string;
  realRoot: string;
  root: string;
};

// pinned: from-real-root.test.ts
export const fromRealRoot = ({ file, realRoot, root }: FromRealRootOptions): string =>
  file.startsWith(`${realRoot}/`) ? `${root}${file.slice(realRoot.length)}` : file;
