//shabbat.service
import { getUpcomingShabbatsFromCalendar } from './calendar.service';
import { supabase } from './database.service';
import moment from 'moment-timezone';
import { ShabbatDataForFrontend, LocationDataForFrontend } from '@eventix/shared';
import { getAccountIdByUserId } from '../services/users.service';

type SharedLocation = {
    id: string;
    created_at: string;
    location_b: {
        id: string;
        name: string;
        address: string;
    }[];

    account_b: {
        id: string;
        name: string;
    }[];
};
type ConnectionFull = {
    id: string;
    created_at: string;
    location_b: {
        id: string;
        name: string;
        address: string;
    } | null;
    account_b: {
        id: string;
        name: string;
    } | null;
};
export type SharedLocationConnection = {
  id: string;
  created_at: string;

  location_b: {
    id: string;
    name: string;
    address: string;
  };

  account_b: {
    id: string;
    name: string;
  };
};
export const shabbatService = {
    getAllUpcomingShabbats: async (
        userId: string,
        limit: number = 4,
        offset: number = 0
    ): Promise<ShabbatDataForFrontend[]> => {
        try {
            //שליפת מזהה החשבון מהפונקציה בuser.service
            const accountId = await getAccountIdByUserId(userId);
            if (!accountId) {
                console.warn(`User ${userId} not found or has no account_id.`);
                return []; // אם אין accountId, אין טעם להמשיך
            }
            // קבלת שבתות מהלוח
            const selectedShabbats = getUpcomingShabbatsFromCalendar(new Date(), limit, offset);
            if (selectedShabbats.length === 0) {
                return [];
            }
            // שליפת מיקומי המשתמש
            const { data: locationsData, error: locationsError } = await supabase
                .from('locations')
                .select('id, name, address, location_type')
                .eq('account_id', accountId);

            if (locationsError) {
                console.error('Error fetching locations:', locationsError.message);
                throw new Error('Failed to retrieve location data.');
            }
            const allUserLocations = locationsData || [];

            if (allUserLocations.length === 0) {
                return selectedShabbats.map(shabbat => ({
                    dateEnglish: shabbat.dateEnglish,
                    dateHebrew: shabbat.dateHebrew,
                    parasha: shabbat.parasha,
                    locations: []
                }));
            }
            const userLocationIds = allUserLocations.map(loc => loc.id);
            const shabbatDatesStrings = selectedShabbats.map(s => moment(s.date).format('YYYY-MM-DD'));

            if (userLocationIds.length === 0 || shabbatDatesStrings.length === 0) {
                return selectedShabbats.map(shabbat => ({
                    dateEnglish: shabbat.dateEnglish,
                    dateHebrew: shabbat.dateHebrew,
                    parasha: shabbat.parasha,
                    locations: []
                }));
            }
            // שליפת תוכניות (plans) לכל התאריכים הנבחרים, בלי לסנן לפי location_id
            const { data: plansData, error: plansError } = await supabase
                .from('plans')
                .select('id, location_id, date, status, account_id')
                .in('date', shabbatDatesStrings);

            if (plansError) {
                console.error('Error fetching plans:', plansError.message);
                throw new Error('Failed to retrieve plans data.');
            }
            const allRelevantPlans = plansData || [];

            // ➕ הוספת שליפת location_connections
            const { data: locationConnectionsData, error: locationConnectionsError } = await supabase
                .from('location_connections')
                .select('*');

            if (locationConnectionsError) {
                console.error('Error fetching location connections:', locationConnectionsError.message);
                throw new Error('Failed to retrieve location connection data.');
            }
            const locationConnections = locationConnectionsData || [];

            // שליפת שמות חשבונות למיפוי account_id => name
            const allAccountIdsInPlans = Array.from(new Set(allRelevantPlans.map(p => p.account_id)));
            let accountsMap: Map<string, string> = new Map();

            if (allAccountIdsInPlans.length > 0) {
                const { data: accountsNamesData, error: accountsNamesError } = await supabase
                    .from('accounts')
                    .select('id, name')
                    .in('id', allAccountIdsInPlans);

                if (accountsNamesError) {
                    console.error('Error fetching account names for plans:', accountsNamesError.message);
                } else {
                    accountsNamesData?.forEach(account => {
                        accountsMap.set(account.id, account.name);
                    });
                }
            }

            const finalShabbats: ShabbatDataForFrontend[] = [];

            for (const shabbat of selectedShabbats) {
                const currentShabbatDate = shabbat.date;
                const currentShabbatDateString = moment(currentShabbatDate).format('YYYY-MM-DD');

                const locationsForThisShabbat: LocationDataForFrontend[] = [];

                for (const userLocation of allUserLocations) {
                    const locationId = userLocation.id;

                    // סינון תוכניות לפי קשרים ב-location_connections
                    const plansForThisLocationAndShabbat = allRelevantPlans.filter(plan => {
                        const planDateStr = moment(plan.date).format('YYYY-MM-DD');
                        if (planDateStr !== currentShabbatDateString) return false;

                        // בדיקה בטבלת location_connections האם יש קשר בין המשתמש + מיקום לבין המשתמש + מיקום של התוכנית
                        return locationConnections.some(conn =>
                            conn.account_a_id === accountId &&
                            conn.location_a_id === locationId &&
                            conn.account_b_id === plan.account_id &&
                            conn.location_b_id === plan.location_id
                        );
                    });

                    // מציאת הסטטוס שלי (של המשתמש המחובר) באותו מיקום ושבת
                    let myStatusValue = '?';
                    const userPlanForThisShabbatAndLocation = allRelevantPlans.find(
                        p => p.account_id === accountId
                    );
                    if (userPlanForThisShabbatAndLocation?.status) {
                        myStatusValue = userPlanForThisShabbatAndLocation.status;
                    }

                    // peopleCount: ספירת אנשים רשומים למיקום ולשבת זו
                    const peopleCount = plansForThisLocationAndShabbat.length;

                    let confirmedCount = 0;
                    let pendingCount = 0;
                    const confirmedNames: string[] = [];
                    const pendingNames: string[] = [];

                    for (const plan of plansForThisLocationAndShabbat) {
                        const accountName = accountsMap.get(plan.account_id) || `חשבון ${plan.account_id.substring(0, 4)}`;
                        if (plan.status === 'going') {
                            confirmedCount++;
                            confirmedNames.push(accountName);
                        } else if (plan.status === 'tentative') {
                            pendingCount++;
                            pendingNames.push(accountName);
                        }
                    }

                    locationsForThisShabbat.push({
                        id: userLocation.id,
                        type: userLocation.location_type || 'home',
                        name: userLocation.name,
                        subtitle: userLocation.address,
                        // people: `${peopleCount} people`,
                        // myStatus: myStatusValue
                        myStatus: myStatusValue,
                        confirmedCount,
                        pendingCount,
                        confirmedNames,
                        pendingNames,
                    });
                }

                finalShabbats.push({
                    dateEnglish: shabbat.dateEnglish,
                    dateHebrew: shabbat.dateHebrew,
                    parasha: shabbat.parasha,
                    locations: locationsForThisShabbat,
                });
            }

            return finalShabbats;

        } catch (error) {
            console.error('Error in shabbatService.getAllUpcomingShabbats:', error);
            throw new Error('Failed to fetch upcoming shabbats due to a service error. Please try again later.');
        }
    },
    getSharedLocationsByUser: async (userId: string) => {
        console.log(':mag: getSharedLocationsByUser called with userId:', userId);
        const { data, error } = await supabase
            .from('location_connections')
            .select(`
      id,
      created_at,
      location_b:location_b_id (
        id,D
        name,
        address
      ),
      account_b:account_b_id (
        id,
        name
      )
    `)
            .eq('account_a_id', userId);
        if (error)
            throw new Error(error.message);
        console.log(':white_check_mark: getSharedLocationsByUser result data:', data);
        return data;
    },



    deleteLocationShare: async (accountAId: string, accountBId: string) => {
        const { error } = await supabase
            .from('location_connections')
            .delete()
            .eq('account_a_id', accountAId)
            .eq('account_b_id', accountBId);

        if (error)
            throw new Error(error.message);
    },


    //מחזירה למשתמש את כל המיקומים האישיים שלו לשבת מסוימת
    //   כולל הסטטוס האישי שלו בכל מיקום
    //   ואת רשימת החברים שהולכים או מתלבטים (maybe) לגבי כל מיקום
    // לשבת הזו Away מחזירה גם האם המשתמש סימן שהוא  
    getShabbatDecisionData: async (accountId: string, date: string) => {
        try {
            //  שלב 1: שליפת כל המיקומים של המשתמש כולל כתובת
            const { data: locationsData, error: locationsError } = await supabase
                .from('locations')
                .select('id, name, location_type, address')
                .eq('account_id', accountId);

            if (locationsError) {
                console.error('Error fetching locations:', locationsError.message);
                throw new Error('Failed to retrieve locations.');
            }

            const locations = locationsData || [];

            //  שלב 2: שליפת הקשרים של המשתמש
            const { data: connectionsData, error: connectionsError } = await supabase
                .from('location_connections')
                .select('account_b_id')
                .eq('account_a_id', accountId);

            if (connectionsError) {
                console.error('Error fetching connections:', connectionsError.message);
                throw new Error('Failed to retrieve connections.');
            }
            // יוצר מערך של כל מזהי החברים מהתוצאות
            const connectionAccountIds = (connectionsData || []).map(
                (conn: { account_b_id: string }) => conn.account_b_id
            );

            //  שלב 2.5: שליפת השמות של הקשרים

            // יוצר מפה ריקה לאחסון מזהה => שם
            let accountNamesMap = new Map<string, string>();
            if (connectionAccountIds.length > 0) {
                const { data: accountsData, error: accountsError } = await supabase
                    .from('accounts')
                    .select('id, name')
                    .in('id', connectionAccountIds);

                if (accountsError) {
                    console.error('Error fetching account names:', accountsError.message);
                    throw new Error('Failed to retrieve account names.');
                }

                accountNamesMap = new Map<string, string>(
                    (accountsData || []).map((a: { id: string; name: string }) => [
                        a.id,
                        a.name,
                    ])
                );
            }

            //  שלב 3: שליפת התכניות
            const { data: plansData, error: plansError } = await supabase
                .from('plans')
                .select('account_id, location_id, status')
                .eq('date', date)
                .in('account_id', [accountId, ...connectionAccountIds]);

            if (plansError) {
                console.error('Error fetching plans:', plansError.message);
                throw new Error('Failed to retrieve plans.');
            }

            const plans = plansData || [];

            //  שלב 4: בניית התוצאה
            const result = {
                date,
                locations: [] as {
                    id: string;
                    name: string;
                    type: string;
                    subtitle: string;
                    status: string | null;
                    confirmed: string[];
                    maybe: string[];
                }[],
                away: false,
            };

            //  שלב 5: עבור כל מיקום – חיבור סטטוס אישי ורשימת קשרים
            for (const location of locations) {
                const locationId = location.id;

                const myPlan = plans.find(
                    (p) => p.account_id === accountId && p.location_id === locationId
                );
                const status = myPlan?.status || null;

                const confirmed = plans
                    .filter(
                        (p) =>
                            p.location_id === locationId &&
                            p.account_id !== accountId &&
                            p.status === 'going'
                    )
                    .map(
                        (p) =>
                            accountNamesMap.get(p.account_id) ||
                            `Account ${p.account_id}`
                    );

                const maybe = plans
                    .filter(
                        (p) =>
                            p.location_id === locationId &&
                            p.account_id !== accountId &&
                            p.status === 'maybe'
                    )
                    .map(
                        (p) =>
                            accountNamesMap.get(p.account_id) ||
                            `Account ${p.account_id}`
                    );

                result.locations.push({
                    id: locationId,
                    name: location.name,
                    type: location.location_type || 'home',
                    subtitle: location.address || '',
                    status,
                    confirmed,
                    maybe,
                });
            }

            // "away" שלב 6: בדיקה אם המשתמש סימן שהוא 
            const isaway = plans.some(
                (p) => p.account_id === accountId && p.status === 'away'
            );
            result.away = isaway;

            //  שלב 7: החזרת התוצאה
            return result;
        } catch (error) {
            console.error('Error in shabbatService.getShabbatDecisionData:', error);
            throw new Error('Failed to fetch Shabbat decision data.');
        }
    },
    /**
     * שומר את החלטת השבת של המשתמש עבור תאריך מסוים.
     * 
     * אם הסטטוס 'going' או 'away' — מוחק תכנונים קודמים של 'going' או 'away' בלבד לאותו יום
     * ואז מוסיף תכנון חדש.
     * 
     * אם הסטטוס 'maybe' — מוסיף תכנון חדש בלי למחוק אחרים.
     * 
     * @param accountId מזהה המשתמש
     * @param date תאריך השבת
     * @param locationId מזהה המיקום (אם נדרש)
     * @param status סטטוס ההחלטה
     */
savePlan: async (
    accountId: string,
    date: string, // קלט כמו: "August 2,2025"
    locationId: string | null,
    status: "going" | "away" | "maybe" | "tentative"
): Promise<{ success: boolean; status: number; data?: any; message?: string }> => {

    console.log('▶️ savePlan called with:', { accountId, date, locationId, status });

    // ✅ תיקון פורמט התאריך — הוספת רווח אחרי הפסיק אם חסר
    const fixedDateStr = date.replace(/,(\S)/, ', $1');

    // ✅ פענוח התאריך
    const planDateMoment = moment(fixedDateStr, 'MMMM D, YYYY', true);
    if (!planDateMoment.isValid()) {
        console.warn('⛔ Invalid date format after fix:', fixedDateStr);
        return { success: false, status: 400, data: null, message: 'Invalid or past date' };
    }

    if (planDateMoment.isBefore(moment(), 'day')) {
        console.warn('⛔ Date is in the past:', planDateMoment.format());
        return { success: false, status: 400, data: null, message: 'Invalid or past date' };
    }

    const formattedDate = planDateMoment.format('YYYY-MM-DD');
    console.log('✅ Parsed and formatted date:', formattedDate);

    // ✅ בדיקת סטטוס
    if (!['going', 'maybe', 'away', 'tentative'].includes(status)) {
        console.warn('⛔ Invalid status:', status);
        return { success: false, status: 400, data: null, message: 'Invalid status' };
    }

    // ✅ בדיקת מיקום אם נדרש
    if (status !== 'away') {
        if (!locationId) {
            console.warn('⛔ locationId is missing for status:', status);
            return { success: false, status: 400, data: null, message: 'locationId is required for going or maybe' };
        }

        console.log('🔍 Checking location ownership...');
        const { data: locationData, error: locationError } = await supabase
            .from('locations')
            .select('id, account_id')
            .eq('id', locationId)
            .single();

        if (locationError) {
            console.error('❌ Supabase location fetch error:', locationError);
        }
        if (!locationData || locationData.account_id !== accountId) {
            console.warn('⛔ Invalid locationId or not owned by user:', locationData);
            return { success: false, status: 403, data: null, message: 'Invalid locationId' };
        }

        console.log('✅ Location validated:', locationData);
    }

    // ✅ going/away => מחיקה והוספה
    if (status === 'going' || status === 'away'|| status === 'tentative') {
        console.log(`🧹 Deleting existing 'going' or 'away' plans for date ${formattedDate}...`);
        const { error: deleteError } = await supabase
            .from('plans')
            .delete()
            .eq('account_id', accountId)
            .eq('date', formattedDate)
            .in('status', ['going', 'away', 'tentative']);

        if (deleteError) {
            console.error('❌ Failed to delete old plans:', deleteError);
            return { success: false, status: 500, data: null, message: 'Failed to remove existing plan' };
        }

        console.log('➕ Inserting new plan...');
        const { data: insertedData, error: insertError } = await supabase
            .from('plans')
            .insert({
                account_id: accountId,
                location_id: locationId,
                date: formattedDate,
                status,
                created_at: new Date().toISOString()
            })
            .select();

        if (insertError) {
            console.error('❌ Failed to insert new plan:', insertError);
            return { success: false, status: 500, data: null, message: 'Failed to save plan' };
        }

        console.log('✅ Plan saved successfully:', insertedData);
        return { success: true, status: 201, data: insertedData };
    }

    // ✅ maybe => רק הוספה
    if (status === 'maybe') {
        console.log('➕ Inserting maybe plan...');
        const { data: maybeInsertedData, error: insertMaybeError } = await supabase
            .from('plans')
            .insert({
                account_id: accountId,
                location_id: locationId,
                date: formattedDate,
                status: 'maybe',
                created_at: new Date().toISOString()
            })
            .select();

        if (insertMaybeError) {
            console.error('❌ Failed to insert maybe plan:', insertMaybeError);
            return { success: false, status: 500, data: null, message: 'Failed to save maybe plan' };
        }

        console.log('✅ Maybe plan saved successfully:', maybeInsertedData);
        return { success: true, status: 201, data: maybeInsertedData };
    }

    console.warn('⚠️ Unhandled case reached. Should not happen.');
    return { success: true, status: 200, data: null };
},

}


