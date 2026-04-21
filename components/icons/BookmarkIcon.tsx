import React from 'react';

const BookmarkIcon: React.FC<{ className?: string }> = ({ className = "w-6 h-6" }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c.1.121.176.26.224.409.07.214.07.438.07.659v13.018c0 .22-.001.445-.07.659a.983.983 0 0 1-.224.408c-.1.121-.224.223-.365.298-.14.075-.296.12-.463.12H6.94c-.167 0-.323-.045-.463-.12a.983.983 0 0 1-.365-.298c-.1-.121-.176-.26-.224-.408-.07-.214-.07-.438-.07-.659V4.39c0-.22.001-.445.07-.659a.983.983 0 0 1 .224-.408c.1-.121.224-.223.365-.298.14-.075.296.12.463-.12h10.189c.167 0 .323.045.463.12Z" />
  </svg>
);

export default BookmarkIcon;
