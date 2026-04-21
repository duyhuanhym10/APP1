
import React from 'react';

const Spinner: React.FC = () => (
  <div className="flex flex-col items-center justify-center space-y-4">
    <div className="w-16 h-16 border-4 border-dashed rounded-full animate-spin border-purple-400"></div>
    <p className="text-purple-300">AI đang sáng tạo...</p>
  </div>
);

export default Spinner;
