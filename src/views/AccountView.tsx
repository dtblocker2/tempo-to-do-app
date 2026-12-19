import { useRef, useState } from 'react';
import { Camera, Check, Save } from 'lucide-react';
import { useStore } from '../lib/store';

const readImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });

export function AccountView() {
  const { data, updateProfile, notify } = useStore();
  const p = data.profile ?? { name: '', email: '', phone: '', bio: '', location: '', updatedAt: '' };
  const [name, setName] = useState(p.name);
  const [email, setEmail] = useState(p.email);
  const [phone, setPhone] = useState(p.phone);
  const [location, setLocation] = useState(p.location);
  const [birthday, setBirthday] = useState(p.birthday ?? '');
  const [school, setSchool] = useState(p.school ?? '');
  const [major, setMajor] = useState(p.major ?? '');
  const [hobbies, setHobbies] = useState(p.hobbies ?? '');
  const [emergencyContact, setEmergencyContact] = useState(p.emergencyContact ?? '');
  const [bio, setBio] = useState(p.bio);
  const [notes, setNotes] = useState(p.notes ?? '');
  const [avatar, setAvatar] = useState(p.avatar ?? '');
  const avatarRef = useRef<HTMLInputElement>(null);

  const save = () => {
    updateProfile({ name, email, phone, location, birthday, school, major, hobbies, emergencyContact, bio, notes, avatar: avatar || undefined });
    notify('Account details saved', 'success');
  };

  const onAvatar = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Choose an image file for your photo', 'warning');
      return;
    }
    if (file.size > 1_500_000) {
      notify('Photo is too large. Use an image under 1.5 MB.', 'warning');
      return;
    }
    try {
      const dataUrl = await readImage(file);
      setAvatar(dataUrl);
      updateProfile({ avatar: dataUrl });
    } catch {
      notify('Could not read that image', 'warning');
    }
    if (avatarRef.current) avatarRef.current.value = '';
  };

  const initials = (name.trim() || 'You')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="tool-page account-view">
      <header className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">My account</h1>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={save}><Save size={16} /> Save details</button>
          </div>
        </div>
      </header>

      <div className="account-layout">
        <section className="panel account-card account-id-card">
          <div className="account-avatar-row">
            <button type="button" className="account-avatar" onClick={() => avatarRef.current?.click()} aria-label="Change profile photo" title="Change photo">
              {avatar ? <img src={avatar} alt="Profile" /> : <span>{initials}</span>}
              <i className="account-avatar-cam"><Camera size={14} /></i>
            </button>
            <div className="account-id-text">
              <strong>{name.trim() || 'Your name'}</strong>
              <span>{major.trim() || school.trim() || 'Add your school or course'}</span>
              {avatar && (
                <button type="button" className="link-btn" onClick={() => { setAvatar(''); updateProfile({ avatar: undefined }); }}>Remove photo</button>
              )}
            </div>
            <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(e) => void onAvatar(e.target.files?.[0] ?? null)} />
          </div>

          <h2 className="account-section-title">Personal details</h2>
          <div className="account-grid">
            <label className="account-field">
              <span>Full name</span>
              <input className="field" value={name} onChange={(e) => { setName(e.target.value); updateProfile({ name: e.target.value }); }} placeholder="e.g. Alex Morgan" maxLength={60} />
            </label>
            <label className="account-field">
              <span>Email</span>
              <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" maxLength={80} />
            </label>
            <label className="account-field">
              <span>Phone</span>
              <input className="field" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Your phone number" maxLength={40} />
            </label>
            <label className="account-field">
              <span>Location</span>
              <input className="field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City or address" maxLength={80} />
            </label>
            <label className="account-field">
              <span>Birthday</span>
              <input className="field" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
            </label>
            <label className="account-field">
              <span>Emergency contact</span>
              <input className="field" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Name and phone" maxLength={80} />
            </label>
            <label className="account-field">
              <span>School or college</span>
              <input className="field" value={school} onChange={(e) => setSchool(e.target.value)} placeholder="e.g. Riverside College" maxLength={80} />
            </label>
            <label className="account-field">
              <span>Course or major</span>
              <input className="field" value={major} onChange={(e) => setMajor(e.target.value)} placeholder="e.g. Computer Science" maxLength={80} />
            </label>
            <label className="account-field account-field-wide">
              <span>Hobbies & interests</span>
              <input className="field" value={hobbies} onChange={(e) => setHobbies(e.target.value)} placeholder="e.g. sketching, running, chess" maxLength={120} />
            </label>
          </div>
        </section>

        <section className="panel account-card account-diary-card">
          <h2 className="account-section-title">About me</h2>
          <label className="account-field">
            <span>Short bio</span>
            <textarea className="field account-textarea" value={bio} onChange={(e) => setBio(e.target.value)} rows={4} placeholder="A few lines about yourself…" maxLength={600} />
          </label>
          <div className="account-paper-lines">
            <label className="account-field">
              <span>Personal notes</span>
              <textarea
                className="field account-textarea account-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={9}
                placeholder={'Write anything you want to remember…\n\n• goals for this term\n• people to call\n• small wins'}
                maxLength={2000}
              />
            </label>
          </div>
          <div className="account-save-row">
            <span className="account-saved-note"><Check size={14} /> {p.updatedAt ? `Last saved ${new Date(p.updatedAt).toLocaleString()}` : 'Not saved yet'}</span>
            <button className="btn btn-primary" onClick={save}><Save size={16} /> Save details</button>
          </div>
        </section>
      </div>
    </div>
  );
}
