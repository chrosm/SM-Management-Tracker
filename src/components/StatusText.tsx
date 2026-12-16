import React from 'react';
import { CheckCircle2, Circle, Clock, Eye, Play, XCircle } from 'lucide-react';
import { ActionStatus, MeetingStatus } from '../types/meeting';

export const MeetingStatusLabel: React.FC<{ status: MeetingStatus }> = ({ status }) => {
  switch (status) {
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11654c] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Completed</span>
        </span>
      );
    case 'In Progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b2cd1] whitespace-nowrap">
          <Play className="w-3.5 h-3.5 shrink-0" />
          <span>In Progress</span>
        </span>
      );
    case 'Cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#b52762] whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Cancelled</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#87481c] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Scheduled</span>
        </span>
      );
  }
};

export const ActionStatusLabel: React.FC<{ status: ActionStatus }> = ({ status }) => {
  switch (status) {
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11654c] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Completed</span>
        </span>
      );
    case 'Under Review':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6936dc] whitespace-nowrap">
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>Under Review</span>
        </span>
      );
    case 'In Progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#87481c] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>In Progress</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#655b76] whitespace-nowrap">
          <Circle className="w-3.5 h-3.5 shrink-0" />
          <span>To Do / Not Started</span>
        </span>
      );
  }
};
