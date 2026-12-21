import { EnvironmentOutlined } from '@ant-design/icons';
import type { Moment } from '../types';
import { QuoteCard } from './MomentQuote';
import { locationName } from '../locations';
import { MomentVoicePlayer } from './MomentVoice';

export function MomentTail({
  moment
}: {
  moment: Pick<Moment, 'location' | 'voiceLast' | 'quoteId' | 'quote'> & { voice: { url: string; durationMs: number } | null };
}) {
  const location = moment.location && (
    <span className="star-place">
      <EnvironmentOutlined />
      {locationName(moment.location)}
    </span>
  );
  return (
    <>
      {moment.voiceLast && location}
      {moment.voice && (
        <div className="moment-card-voice">
          <MomentVoicePlayer voice={moment.voice} />
        </div>
      )}
      {!moment.voiceLast && location}
      <QuoteCard quote={moment.quote} quoteId={moment.quoteId} />
    </>
  );
}
