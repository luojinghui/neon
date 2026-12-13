'use client';

import { Popover } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { CameraOutlined, CheckOutlined, CloseOutlined, EditOutlined, PictureOutlined, PlusOutlined, UndoOutlined } from '@ant-design/icons';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { ImagePreview } from '@/components/image-viewer/ImagePreview';
import { ContactActions } from '@/app/social/ContactActions';
import { updateCurrentProfile, uploadProfileMedia } from '../client';
import { AVATAR_PRESETS, BANNER_PRESETS, getProfileAvatar, type ProfileUpdateInput, type PublicProfile } from '../types';
import { ProfileBannerView } from './ProfileBanner';

type EditableField = 'name' | 'userId' | 'bio';
type Props = {
  profile: PublicProfile;
  isOwner: boolean;
  section: string;
  onSaved: (profile: PublicProfile) => void;
  onCompose: () => void;
};

export function ProfileIdentity({ profile, isOwner, section, onSaved, onCompose }: Props) {
  const [editing, setEditing] = useState<EditableField | null>(null);
  const [showEdits, setShowEdits] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [appearance, setAppearance] = useState<'avatar' | 'banner' | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const canEdit = isOwner && !profile.isSystem;
  const controlsDisabled = busy || editing !== null;

  const avatar = getProfileAvatar(profile);
  const valid = editing === 'userId' ? /^[A-Za-z0-9]{3,20}$/.test(draft) : editing !== 'name' || Boolean(draft.trim());

  const persist = async (changes: Partial<ProfileUpdateInput>) => {
    const updated = await updateCurrentProfile({
      name: profile.name, userId: profile.userId, bio: profile.bio,
      avatarUrl: profile.avatarUrl, banner: profile.banner, ...changes
    });
    onSaved(updated);
    setEditing(null);
    setAppearance(null);
  };

  const save = async (changes: Partial<ProfileUpdateInput>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await persist(changes); }
    catch (saveError) { setError(saveError instanceof Error ? saveError.message : '保存失败，请重试'); }
    finally { setBusy(false); }
  };

  const upload = async (file: File | undefined, kind: 'avatar' | 'banner') => {
    if (!file || controlsDisabled) return;
    setBusy(true);
    setError('');
    try {
      const url = await uploadProfileMedia(file, kind);
      await persist(kind === 'avatar' ? { avatarUrl: url } : { banner: { type: 'image', value: url } });
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : '上传失败，请重试');
    } finally {
      setBusy(false);
      if (avatarInput.current) avatarInput.current.value = '';
      if (bannerInput.current) bannerInput.current.value = '';
    }
  };

  const startEditing = (field: EditableField) => {
    setDraft(profile[field]);
    setEditing(field);
    setAppearance(null);
    setError('');
  };

  const editButton = (field: EditableField, label: string) => canEdit && (
    <Button variant="ghost" size="sm" iconOnly type="button" className="profile-edit-trigger" aria-label={label} title={label} disabled={controlsDisabled} onClick={() => startEditing(field)}>
      <EditOutlined aria-hidden="true" />
    </Button>
  );

  const fieldEditor = (field: EditableField, label: string) => (
    <form className={`profile-inline-editor is-${field}`} onSubmit={(event) => {
      event.preventDefault();
      if (valid) void save({ [field]: draft.trim() });
    }} onKeyDown={(event) => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing && !busy) { event.preventDefault(); setEditing(null); setError(''); }
    }}>
      <label className="sr-only" htmlFor={`profile-edit-${field}`}>{label}</label>
      {field === 'bio' ? (
        <Textarea id={`profile-edit-${field}`} autoFocus maxLength={160} rows={1} autoSize={{ minRows: 1, maxRows: 6 }}
          value={draft} disabled={busy} onChange={(event) => setDraft(event.target.value)} />
      ) : (
        <Input id={`profile-edit-${field}`} autoFocus maxLength={field === 'name' ? 32 : 20} value={draft}
          prefix={field === 'userId' ? '@' : undefined} disabled={busy} autoComplete="off" autoCapitalize="none" spellCheck={false}
          onChange={(event) => setDraft(field === 'userId' ? event.target.value.replace(/[^a-zA-Z0-9]/g, '') : event.target.value)} />
      )}
      <Button variant="ghost" size="sm" aria-label="取消" icon={<CloseOutlined />} disabled={busy}
        onClick={() => { setEditing(null); setError(''); }} />
      <Button variant="primary" size="sm" type="submit" aria-label="保存" icon={<CheckOutlined />} loading={busy} disabled={!valid} />
    </form>
  );

  return <div className="profile-header" data-show-edits={showEdits}>
    <div className="profile-cover">
      <ProfileBannerView banner={profile.banner} className="h-full" />
      {canEdit && <Popover
        trigger="click" fitViewport boundaryPadding={12}
        placement="bottomRight"
        bodyStyle={{ padding: 12 }}
        open={appearance === 'banner'}
        onOpenChange={(open) => setAppearance(open ? 'banner' : null)}
        content={<div className="profile-cover-options">
          <div className="profile-cover-presets">
            {BANNER_PRESETS.map((preset) => <Button variant="outline" key={preset.id} type="button" disabled={busy} aria-label={`使用${preset.label}封面`} aria-pressed={profile.banner.type === 'preset' && profile.banner.value === preset.id} onClick={() => void save({ banner: { type: 'preset', value: preset.id } })}>
              <ProfileBannerView banner={{ type: 'preset', value: preset.id }} />{preset.label}
            </Button>)}
          </div>
          <Button variant="ghost" type="button" className="profile-media-option" icon={<PictureOutlined />} disabled={busy} onClick={() => bannerInput.current?.click()}>上传封面</Button>
        </div>}
      >
        <Button variant="outline" type="button" className="profile-cover-edit" icon={<PictureOutlined />} loading={busy && appearance === 'banner'} disabled={controlsDisabled}>更换封面</Button>
      </Popover>}
    </div>

    <div className="profile-identity">
      <div className="profile-identity-row">
        <div className="profile-avatar">
          <ImagePreview images={[{ id: 'avatar', url: avatar, name: `${profile.name}的头像` }]} imageId="avatar" className="relative h-full w-full" title="头像">
            <Image src={avatar} alt={`${profile.name}的头像`} fill sizes="120px" priority unoptimized className="profile-avatar-image" />
          </ImagePreview>
          {canEdit && <Popover
            trigger="click" fitViewport boundaryPadding={12}
            placement="bottomLeft"
            bodyStyle={{ padding: 12 }}
            open={appearance === 'avatar'}
            onOpenChange={(open) => setAppearance(open ? 'avatar' : null)}
            content={<div className="profile-cover-options">
              <div className="profile-avatar-presets">
                {AVATAR_PRESETS.map(({ url, label }) => (
                  <Button key={url} variant="ghost" data-ui-surface="" aria-label={`使用${label}头像`}
                    aria-pressed={avatar === url} disabled={busy} onClick={() => void save({ avatarUrl: url })}>
                    <Image src={url} alt="" width={60} height={60} unoptimized />
                  </Button>
                ))}
              </div>
              <div className="profile-avatar-actions">
                <Button variant="ghost" icon={<CameraOutlined />} disabled={busy} onClick={() => avatarInput.current?.click()}>上传头像</Button>
                <Button variant="ghost" icon={<UndoOutlined />} disabled={busy || !profile.avatarUrl} onClick={() => void save({ avatarUrl: '' })}>恢复默认</Button>
              </div>
            </div>}
          >
            <Button variant="outline" icon={<CameraOutlined />} className="profile-avatar-edit" loading={busy && appearance === 'avatar'}
              disabled={controlsDisabled} aria-label="更换头像" title="更换头像" />
          </Popover>}
        </div>
        <div className="profile-name-block">
          {editing === 'name' ? fieldEditor('name', '个人名称') : <div className="profile-name-line">
            <h1>{profile.name}</h1>
            {profile.isSystem && <span className="profile-official">官方</span>}
            {editButton('name', '编辑昵称')}
          </div>}
          {editing === 'userId' ? fieldEditor('userId', '专属 ID') : <div className="profile-handle"><span>@{profile.userId}</span>{editButton('userId', '编辑专属 ID')}</div>}
        </div>
        <div className="profile-primary-action">
          {canEdit && <Button variant="ghost" iconOnly className="profile-toggle-edits"
            aria-label="编辑资料" aria-pressed={showEdits} disabled={controlsDisabled}
            onClick={() => setShowEdits(!showEdits)}>
            {showEdits ? <CheckOutlined /> : <EditOutlined />}
          </Button>}
          {!profile.isSystem && <ContactActions key={profile.publicKey} contact={profile} profileSection={section} self={isOwner} />}
          {canEdit && <Button variant="primary" type="button" className="profile-compose" onClick={onCompose}><PlusOutlined aria-hidden="true" />星语</Button>}
        </div>
      </div>

      <div className="profile-bio">
        {editing === 'bio' ? fieldEditor('bio', '个人简介') : <div className="profile-bio-display">
          <p className={profile.bio ? '' : 'is-empty'}>{profile.bio || (canEdit ? '添加简介' : '暂无简介')}</p>
          {editButton('bio', '编辑个人简介')}
        </div>}
      </div>
      {error && <p className="profile-save-error" role="alert">{error}</p>}
    </div>
    {canEdit && <>
      <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => void upload(event.target.files?.[0], 'avatar')} />
      <input ref={bannerInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => void upload(event.target.files?.[0], 'banner')} />
    </>}
  </div>;
}
