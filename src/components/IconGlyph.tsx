import {
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  CheckSquare,
  Code2,
  Cpu,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  Palette,
  Sparkles,
  Wrench,
} from 'lucide-react';

export const AVAILABLE_ICON_NAMES = [
  'BookOpen',
  'Wrench',
  'Bot',
  'Code2',
  'CheckSquare',
  'Briefcase',
  'Palette',
  'FileText',
  'Building2',
  'Globe',
  'GraduationCap',
  'Cpu',
  'Sparkles',
  'Layers',
] as const;

export function IconGlyph({
  name,
  className = 'h-5 w-5',
}: {
  name?: string;
  className?: string;
}) {
  switch (name) {
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'Wrench':
      return <Wrench className={className} />;
    case 'Bot':
      return <Bot className={className} />;
    case 'Code2':
      return <Code2 className={className} />;
    case 'CheckSquare':
      return <CheckSquare className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'Palette':
      return <Palette className={className} />;
    case 'FileText':
      return <FileText className={className} />;
    case 'Building2':
      return <Building2 className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Cpu':
      return <Cpu className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Layers':
      return <Layers className={className} />;
    default:
      return <Globe className={className} />;
  }
}
