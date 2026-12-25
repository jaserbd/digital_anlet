import type { ReactElement } from 'react';
import ApartmentIcon from '@mui/icons-material/Apartment';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutlineOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import CalculateOutlinedIcon from '@mui/icons-material/CalculateOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import GroupAddOutlinedIcon from '@mui/icons-material/GroupAddOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LeaderboardOutlinedIcon from '@mui/icons-material/LeaderboardOutlined';
import ListAltIcon from '@mui/icons-material/ListAlt';
import LockOpenOutlinedIcon from '@mui/icons-material/LockOpenOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutlined';
import PersonAddAltIcon from '@mui/icons-material/PersonAddAlt';
import PublicIcon from '@mui/icons-material/Public';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import SpeedIcon from '@mui/icons-material/Speed';
import StarOutlineIcon from '@mui/icons-material/StarBorder';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';

/** One icon per sub-page (PageTabs), the same on every page. Keyed by the tab's key. */
export const TAB_ICONS: Record<string, ReactElement> = {
  overview: <DashboardOutlinedIcon />,
  gap: <TrendingUpIcon />,
  value: <CalculateOutlinedIcon />,
  people: <GroupsOutlinedIcon />,
  users: <GroupsOutlinedIcon />,
  answers: <FactCheckOutlinedIcon />,
  indicators: <SpeedIcon />,
  comments: <ChatBubbleOutlineIcon />,
  natcos: <PublicIcon />,
  projects: <FolderOutlinedIcon />,
  organizations: <ApartmentIcon />,
  benchmarking: <LeaderboardOutlinedIcon />,
  'create-user': <PersonAddAltIcon />,
  add: <GroupAddOutlinedIcon />,
  questionnaires: <AssignmentOutlinedIcon />,
  settings: <LockOpenOutlinedIcon />,
  lists: <ListAltIcon />,
  email: <MailOutlineIcon />,
  score: <StarOutlineIcon />,
  automation: <SmartToyOutlinedIcon />,
};
