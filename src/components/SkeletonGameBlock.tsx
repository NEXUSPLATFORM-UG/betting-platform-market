const SkeletonGameBlock = () => {
  return (
    <div className="bg-card border border-border rounded-lg mb-3 overflow-hidden">
      <div className="bg-muted px-4 py-2 border-b border-border">
        <div className="shimmer w-[100px] h-[10px] rounded" />
      </div>
      <div className="p-4 grid grid-cols-[1fr_auto] gap-5">
        <div>
          <div className="shimmer w-[150px] h-[15px] rounded mb-2.5" />
          <div className="shimmer w-[120px] h-[15px] rounded" />
        </div>
        <div className="flex gap-1">
          <div className="shimmer w-[75px] h-[45px] rounded" />
          <div className="shimmer w-[75px] h-[45px] rounded" />
        </div>
      </div>
    </div>
  );
};

export default SkeletonGameBlock;
