
let userAccounts = [];

let userCategories = {
    income: [],
    expense: [],
    neutral: []
};

let transactions = [];
let userLoans = [];

let activePage = 'dashboard';
let deleteTargetId = null;
let deleteTypeContext = 'transaction';
let detailTransactionId = null;
let chartIncExpInstance = null;
let chartCatInstance = null;
let chartBalanceInstance = null;
let dashboardChartAnimationPending = false;
let dashboardChartAnimationPlayed = false;
let isBalanceHidden = false;
let isInitialLoading = false;
let saveTimer = null;
let saveInFlight = false;
let saveQueued = false;
let loadInFlight = false;
let saveBlocked = false;
let realtimeRefreshTimer = null;
let lastLocalSaveAt = 0;
let localMutationVersion = 0;
let transactionSearchTimer = null;
let loanTypeFilter = 'all';
let loanStatusFilter = 'unpaid';
let loanMonthFilter = '';

let repaymentFlowSourceMode = 'existing';
let repaymentFlowSourceTransactionId = '';
let repaymentFlowType = 'Piutang';
let repaymentFlowTransactionSearch = '';
let repaymentFlowLoanSearch = '';
let repaymentFlowSelectedLoanIds = [];

let loanRepaymentTargetId = null;
let loanRepaymentMode = 'existing';
let loanRepaymentSearchQuery = '';
let loanRepaymentSelectedIds = new Set();

let loanDetailTargetId = null;
let loanUnlinkTargetTransactionId = null;
let loanDeleteTargetId = null;


const SAVE_DELAY = 650;
const emptyStateHTML = `<div class="p-6 flex flex-col items-center justify-center text-slate-300 dark:text-slate-700 w-full col-span-full">
    <i data-lucide="inbox" class="w-10 h-10 mb-2 stroke-[1.5]"></i>
    <span class="text-xs text-slate-400 italic">Data Tidak Tersedia</span>
</div>`;


