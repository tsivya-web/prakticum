import React, { useEffect, useState } from 'react';
import { AccountUser, AccountLocation } from '@eventix/shared';
import { getUsersInMyAccount, getLocationsInMyAccount, addLocation, updateLocation } from '../../services/accountService';
import LocationModal from './LocationModal';
import { toast } from 'react-toastify';
import { useTranslation } from "react-i18next";
import i18n from 'i18next';
import { useNavigate } from 'react-router-dom';



const ProfileSettings: React.FC = () => {

  const [members, setMembers] = useState<AccountUser[] | null>(null);
  const [accountName, setAccountName] = useState<string | null>(null);
  const [locations, setLocations] = useState<AccountLocation[] | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [accountId, setAccountId] = useState<string>('');
  const [locationToEdit, setLocationToEdit] = useState<AccountLocation | null>(null);
  const [notAuthorized, setNotAuthorized] = useState(false);

  const { t }: { t: (key: string) => string } = useTranslation();
  const isRTL = i18n.dir() === 'rtl';
  const navigate = useNavigate()
  const frontendUrl = process.env.REACT_APP_FRONTEND_URL;



  const handleError = (err: any, context: 'users' | 'locations') => {
    const status = err?.response?.status;
    const message = err?.response?.data?.message || err?.message || '';

    const toastId = 'auth-error';

    if ((status === 401 || message.includes('401')) && !toast.isActive(toastId)) {
      localStorage.setItem('eventSharedUrl', window.location.pathname + window.location.search);
      setNotAuthorized(true);
      toast.error(t('Errors.unauthorized'), { toastId });
      return;
    }

    const contextId = `error-${context}`;
    if (!toast.isActive(contextId)) {
      if (context === 'users') {
        toast.error(t('Errors.users'), { toastId: contextId });
      } else if (context === 'locations') {
        toast.error(t('Errors.locations'), { toastId: contextId });
      } else {
        toast.error(t('Errors.general'), { toastId: contextId });
      }
    }

    console.error(`[${context}]`, err);
  };

  const refreshLocations = () => {
    getLocationsInMyAccount()
      .then((res) => {
        console.log(res.data);
        setLocations(res.data);
      })
      .catch((err) => handleError(err, 'locations'));
  };
  const handleCopyLink = () => {
    console.log(accountId)
    if (accountId) {
      const inviteUrl = `${frontendUrl}/invite/${accountId}`;
      navigator.clipboard.writeText(inviteUrl);
      toast.success(t('ShareLocationFirst.copy_success'));
    }
  };

  const handleShareWhatsApp = () => {
    const inviteUrl = `${frontendUrl}/invite/${accountId}`;
    const message =
      `היי! יצרתי חשבון שיתוף שבת עבורנו \n\n` +
      `הצטרפ/י אליי כאן:\n` +
      `${inviteUrl}`;
    const whatsappLink = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappLink, '_blank');
  };



  function hexToString(hex: string): string {
    if (hex.startsWith('\\x')) {
      hex = hex.slice(2);
    }
    let str = '';
    for (let i = 0; i < hex.length; i += 2) {
      str += String.fromCharCode(parseInt(hex.substr(i, 2), 16));
    }
    return str;
  }


  const handleSaveOrUpdate = (location: AccountLocation) => {

    if (locationToEdit) {
      updateLocation(location)
        .then(() => {
          toast.success(t("Success.locationUpdated"));
          refreshLocations();
        })
        .catch((err) => {
          handleError(err, 'locations');
        });
    } else {
      addLocation(location)
        .then((res) => {
          console.log(res);
          toast.success(t('Success.locationSaved'));
          refreshLocations();
        })
        .catch((err) => {
          handleError(err, 'locations');
        });
    }

    setLocationToEdit(null); // איפוס העריכה
    setIsModalOpen(false);   // סגירת המודל
  };



  useEffect(() => {
    getUsersInMyAccount()
      .then((res) => {
        console.log(res);
        setNotAuthorized(false);
        setMembers(res.data);
        setAccountName(res.accountName);
        setAccountId(res.accountId);
      })
      .catch((err) => handleError(err, 'users'));

    getLocationsInMyAccount()
      .then((res) => {
        console.log(res.data);
        setLocations(res.data);
      })
      .catch((err) => handleError(err, 'locations'));
  }, []);



  // const shareLinks = [
  //   { icon: '🔗', className: 'bg-blue-100 text-blue-700', name: 'Family Link', details: 'All locations • 5 people have access' },
  //   { icon: '🔗', className: 'bg-gray-100 text-gray-600', name: 'Friends Link', details: 'Tel Aviv only • 8 people have access' },
  // ];
  if (notAuthorized) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white shadow-md rounded-2xl p-8 text-center">
          <h2 className="text-xl font-bold mb-4">עליך להתחבר</h2>
          <p className="mb-6">כדי להצטרף לחשבון, אנא התחבר/י קודם.</p>
          <button
            onClick={() => navigate('/login', { state: { from: window.location.pathname } })}
            className="bg-blue-600 hover:bg-blue-700 text-white py-2 px-6 rounded-lg font-semibold"
          >
            להתחברות
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      <div className="sticky top-[64px] z-30 bg-white border-b border-gray-200 px-5 py-4 flex items-center">
        <button className="text-blue-600 text-lg mr-4 ml-4" onClick={() => navigate('/shabbat')}>
          {isRTL ? '→' : ' ←'}
        </button>
        <div className="text-lg font-semibold text-gray-800">{t('ProfileSetting.title')}</div>
      </div>
      
      <button
        onClick={() => navigate('/connections')}
        className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-6 py-2 rounded-full shadow transition ml-4"
      >
        {t('ProfileSetting.manage_connections')}
      </button>


      <div className="p-5 ">
        {/* Account Info */}
        <div className="bg-white rounded-xl shadow mb-5 overflow-hidden">
          <div className="border-b border-gray-100 text-center p-5">
            <div className="text-xl font-semibold text-gray-800 mb-2">{accountName}</div>
          </div>

          <div className="flex justify-between items-center border-b border-gray-100 px-5 py-4">
            <div className="text-base font-semibold text-gray-800">{t('ProfileSetting.account_members')}</div>
          </div>

          <div className="px-5 pb-4">
            {members?.map((m, i) => (
              <div key={i} className="grid grid-cols-[auto_1fr_auto] items-center py-3 border-b last:border-b-0 border-gray-100">
                {(m.profile_image &&
                  (m.profile_image.startsWith('\\x') || /^[0-9a-f]+$/i.test(m.profile_image.replace(/\\x/g, '')))
                ) ? (
                  <img
                    src={hexToString(m.profile_image)}
                    alt={m.name}
                    className="w-11 h-11 rounded-full object-cover mr-3"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center font-semibold text-base mr-3">
                    {m.name?.charAt(0)}
                  </div>
                )}
                <div className="text-center">
                  <div className="text-sm font-medium text-gray-800">{m.name}</div>
                </div>
                <div className="w-11 h-11 mr-3" />
              </div>
            ))}
          </div>
          <div className="bg-gray-100 border-t border-gray-200 px-5 py-4">
            <div className="text-sm font-semibold text-gray-800 mb-1">
              {t('ProfileSetting.invite_family')}
            </div>
            <div className="text-xs text-gray-500 mb-3">
              {t('ProfileSetting.invite_description')}
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleShareWhatsApp}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold py-2 rounded-md"
              >
                {t('ProfileSetting.share_invite_link')}
              </button>

              <button
                onClick={handleCopyLink}
                className="flex-1 bg-gray-300 hover:bg-gray-400 text-gray-800 text-sm font-semibold py-2 rounded-md"
              >
                {t('ProfileSetting.copy_link')}
              </button>
            </div>
          </div>

        </div>

        {/* Locations */}
        <div className="bg-white rounded-xl shadow mb-5 overflow-hidden">
          <div className="flex justify-between items-center border-b border-gray-100 px-5 py-4">
            <div className="text-base font-semibold text-gray-800">{t('ProfileSetting.my_locations')}</div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setLocationToEdit(null);
                  setIsModalOpen(true);
                }}
                className="bg-blue-600 hover:bg-blue-800 text-white text-sm font-semibold py-1.5 px-4 rounded-full"
              >
                {t('ProfileSetting.add')}
              </button>
              <button
                onClick={() => navigate('shareLocation')}
                className="bg-blue-600 hover:bg-blue-800 text-white text-sm font-semibold py-1.5 px-4 rounded-full"
              >
                {t('ProfileSetting.sharing_location')}
              </button>
            </div>
          </div>

          <div className="px-5 pb-4">
            {locations?.map((loc, i) => {
              let icon = '📍';
              let bgColor = 'bg-gray-200';
              let textColor = 'text-gray-700';

              switch (loc.locationType) {
                case 'home':
                  icon = '🏠';
                  bgColor = 'bg-blue-100';
                  textColor = 'text-blue-700';
                  break;
                case 'parents':
                  icon = '👨‍👩‍👧‍👦';
                  bgColor = 'bg-orange-100';
                  textColor = 'text-orange-700';
                  break;
                case 'inlaws':
                  icon = '👰';
                  bgColor = 'bg-purple-100';
                  textColor = 'text-purple-700';
                  break;
                case 'friends':
                  icon = '👥';
                  bgColor = 'bg-green-100';
                  textColor = 'text-green-700';
                  break;
                case 'other':
                default:
                  icon = '📍';
                  bgColor = 'bg-gray-200';
                  textColor = 'text-gray-700';
                  break;
              }

              return (
                <div key={i} className="flex items-center py-3 border-b last:border-b-0 border-gray-100">
                  <div className={`w-11 h-11 rounded-lg flex items-center justify-center text-lg mr-3 ${bgColor} ${textColor}`}>
                    {icon}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-medium text-gray-800">{loc.name}</div>
                    <div className="text-xs text-gray-500">{loc.address}</div>
                  </div>
                  <button onClick={() => { setLocationToEdit(loc); setIsModalOpen(true) }} className="text-xs text-gray-600 border border-gray-300 rounded px-3 py-1 hover:bg-gray-100">{t('ProfileSetting.edit')}</button>
                </div>
              );
            })}
          </div>

        </div>

        {/* Share Links */}
        {/* <div className="bg-white rounded-xl shadow mb-5 overflow-hidden">
          <div className="flex justify-between items-center border-b border-gray-100 px-5 py-4">
            <div className="text-base font-semibold text-gray-800">{t('ProfileSetting.title')}</div>
            <button className="bg-blue-600 hover:bg-blue-800 text-white text-sm font-semibold py-1.5 px-4 rounded-full">+ Create Link</button>
          </div>
          <div className="px-5 pb-4">
            {shareLinks.map((link, i) => (
              <div key={i} className="flex items-center py-3 border-b last:border-b-0 border-gray-100">
                <div className={`w-11 h-11 rounded-lg flex items-center justify-center text-lg mr-3 ${link.className}`}>{link.icon}</div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-gray-800">{link.name}</div>
                  <div className="text-xs text-gray-500">{link.details}</div>
                </div>
                <button className="text-xs text-gray-600 border border-gray-300 rounded px-3 py-1 hover:bg-gray-100">Manage</button>
              </div>
            ))}
          </div>
        </div> */}
      </div>

      <LocationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSaveOrUpdate}
        initialData={locationToEdit}
      />
    </div>
  );
};

export default ProfileSettings;