import React from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { ReflectionStatus } from '../types';

export const ReflectionStatusBadge: React.FC<{ status: ReflectionStatus }> = ({ status }) => {
  if (status === 'Verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Verified
      </span>
    );
  }
  if (status === 'Changes Requested') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
        <AlertCircle className="h-3.5 w-3.5" />
        Changes Requested
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
      <Clock className="h-3.5 w-3.5" />
      Pending Review
    </span>
  );
};
