import { useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { MessageCircle, CheckCircle2, Clock } from 'lucide-react';
import { Doubt } from '@/data/mockData';
import { cn } from '@/lib/utils';
import ImagePreviewModal from './ImagePreviewModal';

interface DoubtCardProps {
  doubt: Doubt;
  onClick: () => void;
}

const DoubtCard = ({ doubt, onClick }: DoubtCardProps) => {
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);

  const handleImageClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsImageModalOpen(true);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'resolved':
        return 'bg-success text-success-foreground';
      case 'answered':
        return 'bg-primary text-primary-foreground';
      case 'unanswered':
        return 'bg-warning text-warning-foreground';
      default:
        return 'bg-secondary text-secondary-foreground';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'resolved':
        return <CheckCircle2 className="w-3 h-3" />;
      case 'answered':
        return <MessageCircle className="w-3 h-3" />;
      case 'unanswered':
        return <Clock className="w-3 h-3" />;
      default:
        return null;
    }
  };

  // Determine display values based on anonymity
  const displayName = doubt.isAnonymous ? 'Working Professional' : doubt.studentName;
  const displayAvatar = doubt.isAnonymous ? 'WP' : doubt.studentAvatar;
  const displayJobTitle = doubt.isAnonymous ? '' : doubt.studentJobTitle;
  const displaySemester = doubt.isAnonymous ? '' : (doubt.semester || '');

  return (
    <Card 
      className="cursor-pointer hover:shadow-md transition-shadow duration-200 bg-card border-border"
      onClick={onClick}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <Avatar className="w-8 h-8">
              <AvatarFallback className={cn(
                "text-xs",
                doubt.isAnonymous ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground"
              )}>
                {displayAvatar}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center flex-wrap gap-x-1">
                <p className="text-sm font-medium text-foreground">{displayName}</p>
                {displayJobTitle && (
                  <span className="text-xs text-muted-foreground">
                    • {displayJobTitle}
                  </span>
                )}
                {displaySemester && (
                  <span className="text-xs text-muted-foreground">
                    • {displaySemester}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{doubt.timestamp}</p>
            </div>
          </div>
          <Badge 
            variant="secondary" 
            className={cn("text-xs", getStatusColor(doubt.status))}
          >
            <div className="flex items-center space-x-1">
              {getStatusIcon(doubt.status)}
              <span className="capitalize">{doubt.status}</span>
            </div>
          </Badge>
        </div>
      </CardHeader>
      
      <CardContent className="pt-0">
        <h3 className="font-semibold text-foreground mb-2 line-clamp-2">
          {doubt.title}
        </h3>
        <p className="text-sm text-muted-foreground mb-3 line-clamp-3">
          {doubt.description}
        </p>
        
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Badge variant="outline" className="text-xs">
              {doubt.subject}
            </Badge>
            <Badge variant="outline" className="text-xs">
              {doubt.category}
            </Badge>
          </div>
          
          <div className="flex items-center space-x-1 text-muted-foreground">
            <MessageCircle className="w-4 h-4" />
            <span className="text-sm">{doubt.responseCount}</span>
          </div>
        </div>
        
        {doubt.imageUrl && (
          <Badge 
            variant="outline" 
            onClick={handleImageClick}
            className="mt-2 cursor-pointer hover:bg-muted transition-colors text-xs px-3 py-2"
          >
            📎 Attachment
          </Badge>
        )}
      </CardContent>

      {doubt.imageUrl && (
        <ImagePreviewModal
          imageUrl={doubt.imageUrl}
          isOpen={isImageModalOpen}
          onClose={() => setIsImageModalOpen(false)}
          alt="Doubt attachment"
        />
      )}
    </Card>
  );
};

export default DoubtCard;
