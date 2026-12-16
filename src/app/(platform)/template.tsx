export default function PlatformTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="animate-in fade-in slide-in-from-right-3 duration-200 ease-out motion-reduce:animate-none">
      {children}
    </div>
  );
}
