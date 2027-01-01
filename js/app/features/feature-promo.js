// "Fitur Baru" on the dashboard: shown once a day, on the first three days the user opens ARAH
// after the feature came out. Those days need not follow each other. Remembered per account on
// this device. For the next feature: change PROMO_ID, promoFeatureUsed and the #featurePromo
// content in index.html.
const PROMO_ID = 'langganan';
const PROMO_DAYS = 3;

// Someone who already has the category knows the feature.
function promoFeatureUsed() {
    return subscriptions.length > 0 || userCategories.expense.some(subIsSubscriptionCategory);
}

function promoKey() {
    return `arahPromo:${PROMO_ID}:${window.ARAHAuth?.getUser?.()?.id || 'anon'}`;
}

function promoDays() {
    try {
        const days = JSON.parse(localStorage.getItem(promoKey()));
        return Array.isArray(days) ? days : [];
    } catch (_) {
        return [];
    }
}

function showFeaturePromo() {
    const dialog = document.getElementById('featurePromo');
    const today = getToday();
    const days = promoDays();
    if (!dialog || dialog.open || days.includes(today) || days.length >= PROMO_DAYS) return;
    // Until the data has loaded, everyone looks like someone without the category.
    if (subscriptionsState !== 'ready' || promoFeatureUsed()) return;
    // Never on top of the tutorial, a form, or another page.
    if (activePage !== 'dashboard' || ob.view || obBlockingModalOpen()) return;

    try {
        localStorage.setItem(promoKey(), JSON.stringify([...days, today]));
    } catch (_) {
        // Without storage the modal would come back on every visit.
        return;
    }
    dialog.showModal();
}

function tryNewFeature() {
    document.getElementById('featurePromo').close();
    switchPage('subscriptions');
    window.scrollTo(0, 0);
}

// Called by onboarding.js after loading, when the tutorial does not open.
let promoReady = false;
window.arahPromoReady = async function () {
    promoReady = true;
    // Wait for the subscriptions and for the opening screen to fade, at most ten seconds.
    for (let i = 0; i < 40 && (subscriptionsState !== 'ready' || obBlockingModalOpen()); i += 1) {
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    showFeaturePromo();
};

// The installed app can stay open for days: coming back to it also counts as opening ARAH.
document.addEventListener('visibilitychange', () => {
    if (promoReady && document.visibilityState === 'visible') showFeaturePromo();
});
