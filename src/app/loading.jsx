export default function Loading() {
  return (
    <div className="min-h-screen bg-surface-1 dark:bg-dark-surface-0 flex flex-col items-center justify-center">
      <img
        src="/logo-mark.png"
        alt=""
        width={80}
        height={80}
        className="w-20 h-20 rounded-2xl animate-pulse mb-4"
      />
      <div className="h-2 w-32 skeleton rounded-full" aria-hidden />
    </div>
  );
}
