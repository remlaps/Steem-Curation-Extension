const CURATION_INDEX = -1;
const AUTHOR_INDEX = -2;
const PAST_PAY_INDEX = -3;

// Matches Condenser's localized curator payout labels (mirrors curatorStringRegex
// in main.js, which loads after this file).
const PAID_CURATOR_REGEX = /(Curators|Curador|Curateurs|Curatori|キュレーター|큐레이터|Kuratorzy|Кураторские|Кураториські|审查收入)/;

const DECIMAL_SYMBOLS = [
    ".",   // Period — used in English-speaking countries (US, UK, etc.)
    ",",   // Comma — used in most of Europe and Latin America
    "·",   // Middle dot — historical / some African and British contexts
    "٫",   // Arabic decimal separator
    "‧",   // Dot operator — occasionally used in Asian locales
    "⎖",   // Rare symbol seen in some technical notations
    "︰",   // Two-dot leader — used in some East Asian number formatting
];

const getPayoutPane = (container) => {
    if (!container) return null;
    return container.matches && container.matches('.Voting__pane')
        ? container
        : container.querySelector('.Voting__pane');
};

const getPayoutMenuItems = (container) => {
    const pane = getPayoutPane(container);
    if (!pane) return [];
    return pane.querySelectorAll('.VerticalMenu li');
};

const isPaidPostMenu = (vertMen) => {
    if (!vertMen || vertMen.length < 3) {
        return false;
    }
    const curatorItem = vertMen[vertMen.length + CURATION_INDEX];
    const curatorText = curatorItem ? curatorItem.textContent : '';
    return PAID_CURATOR_REGEX.test(curatorText);
};

const parseNumericToken = (numToken) => {
    const separators = [];
    for (let i = 0; i < numToken.length; i++) {
        if (DECIMAL_SYMBOLS.includes(numToken[i])) {
            separators.push({ index: i, char: numToken[i] });
        }
    }

    let decimalSymbol = ".";
    let thousandsSymbol = "";
    let normalized = numToken;

    if (separators.length === 1) {
        const sep = separators[0];
        const before = numToken.slice(0, sep.index);
        const after = numToken.slice(sep.index + 1);
        if (sep.char === "," && before.length >= 1 && after.length === 3) {
            thousandsSymbol = ",";
            normalized = before + after;
        } else {
            decimalSymbol = sep.char;
            normalized = `${before}.${after}`;
        }
    } else if (separators.length >= 2) {
        const lastSep = separators[separators.length - 1];
        const allSameChar = separators.every(s => s.char === lastSep.char);
        const allGroupsOfThree = allSameChar && separators.every((s, idx) => {
            const nextIdx = idx + 1 < separators.length ? separators[idx + 1].index : numToken.length;
            return nextIdx - s.index - 1 === 3;
        });

        if (allGroupsOfThree) {
            thousandsSymbol = lastSep.char;
            normalized = numToken.split(lastSep.char).join('');
        } else {
            decimalSymbol = lastSep.char;
            thousandsSymbol = separators[0].char;
            const integerPart = numToken.slice(0, lastSep.index).replace(/[^0-9]/g, '');
            const fractionalPart = numToken.slice(lastSep.index + 1);
            normalized = `${integerPart}.${fractionalPart}`;
        }
    }

    const value = parseFloat(normalized);
    if (!Number.isFinite(value)) {
        return null;
    }

    return { value, decimalSymbol, thousandsSymbol };
};

const parseValue = (valString) => {
    if (typeof valString !== 'string') return null;

    const trimmed = valString.trimEnd();
    if (!trimmed) return null;

    let idx = trimmed.length - 1;
    let currencySymbol = '';
    let csPosition = 'start';
    let currencySpace = '';

    // Check for trailing currency symbol (e.g. "10.00$" in fr, "10.00 $" in it)
    if (!/[0-9]/.test(trimmed[idx]) && !DECIMAL_SYMBOLS.includes(trimmed[idx])) {
        currencySymbol = trimmed[idx];
        csPosition = 'end';
        idx--;

        const spaceEnd = idx + 1;
        while (idx >= 0 && /\s/.test(trimmed[idx])) {
            idx--;
        }
        currencySpace = trimmed.slice(idx + 1, spaceEnd);
    }

    const numEnd = idx + 1;
    while (idx >= 0 && (/[0-9]/.test(trimmed[idx]) || DECIMAL_SYMBOLS.includes(trimmed[idx]))) {
        idx--;
    }
    const numStart = idx + 1;
    const numToken = trimmed.slice(numStart, numEnd);
    if (!/\d/.test(numToken)) {
        return null;
    }

    const parsedNum = parseNumericToken(numToken);
    if (!parsedNum) {
        return null;
    }

    if (csPosition === 'start') {
        const spaceEnd = idx + 1;
        while (idx >= 0 && /\s/.test(trimmed[idx])) {
            idx--;
        }
        currencySpace = trimmed.slice(idx + 1, spaceEnd);

        if (idx >= 0) {
            currencySymbol = trimmed[idx];
            idx--;
        }
    }

    return {
        value: parsedNum.value,
        decimalSymbol: parsedNum.decimalSymbol,
        thousandsSymbol: parsedNum.thousandsSymbol,
        currencySymbol,
        currencySymbolPosition: csPosition,
        currencySpace,
        prefix: trimmed.slice(0, idx + 1),
    };
};

const getPaidPostCurationVal = (post) => {
    const vertMen = getPayoutMenuItems(post);
    if (!isPaidPostMenu(vertMen)) {
        // Payout Declined, pending payout, or list doesn't exist
        return null;
    }
    const curatorItem = vertMen[vertMen.length + CURATION_INDEX];
    return parseValue(curatorItem.textContent);
};

const getPaidPostAuthorVal = (post) => {
    const vertMen = getPayoutMenuItems(post);
    if (!isPaidPostMenu(vertMen)) {
        // Payout Declined, pending payout, or list doesn't exist
        return null;
    }
    const authorItem = vertMen[vertMen.length + AUTHOR_INDEX];
    return parseValue(authorItem.textContent);
};

const parseValueText = (valString) => {
    const parsed = parseValue(valString);
    return parsed ? parsed.prefix : '';
};

const formatAmountParts = (amount, decimalSymbol = ".", thousandsSymbol = "") => {
    // Use fixed decimal formatting so the decimal part is never undefined
    // (Number.toString() drops trailing ".00", which can cause crashes on `.length`)
    const [rawInteger, decimal] = Number(amount).toFixed(2).split('.');
    const groupSep = thousandsSymbol || (decimalSymbol === ',' ? '.' : ',');
    const integer = rawInteger.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep);
    return { integer, decimal };
};

const formatCurrencyAmount = (integer, decimal, decimalSymbol, currencySymbol, csPos, currencySpace = "") => {
    const dec = decimalSymbol || ".";
    const sym = currencySymbol || "";
    const space = currencySpace || "";
    const numberStr = `${integer}${dec}${decimal}`;
    return csPos === "end"
        ? `${numberStr}${space}${sym}`
        : `${sym}${space}${numberStr}`;
};

var updatePaidPostTotalVal = withSilentMutations(function(post, curSymb, csPos, totalVal, decSymb, currencySpace = "", thousandsSymb = "") {
    const pane = getPayoutPane(post);
    const vertMen = getPayoutMenuItems(pane);
    if (vertMen.length < 3) {
        return;
    }
    const parent = vertMen[0].parentNode;
    const existingPastPay = parent.querySelector('#past_payout');
    if (existingPastPay) {
        return;
    }

    const effectiveDecSymb = decSymb || ".";
    const { integer, decimal } = formatAmountParts(totalVal, effectiveDecSymb, thousandsSymb);

    const integerEl = pane.querySelector('span.integer');
    if (!integerEl) return;
    integerEl.textContent = integer;

    const decimalEl = pane.querySelector('span.decimal');
    if (!decimalEl) return;
    decimalEl.textContent = effectiveDecSymb + decimal;

    const pastPayItem = vertMen[vertMen.length + PAST_PAY_INDEX];
    const pastPayParsed = parseValue(pastPayItem.textContent);
    const valueText = pastPayParsed ? pastPayParsed.prefix : '';
    const pastPaySpace = pastPayParsed ? pastPayParsed.currencySpace : currencySpace;
    const pastPayCurSymb = (pastPayParsed && pastPayParsed.currencySymbol) || curSymb;
    const pastPayCsPos = (pastPayParsed && pastPayParsed.currencySymbolPosition) || csPos;

    pastPayItem.id = "past_payout";
    const pastPaySpan = document.createElement('span');
    pastPaySpan.textContent = valueText + formatCurrencyAmount(
        integer,
        decimal,
        effectiveDecSymb,
        pastPayCurSymb,
        pastPayCsPos,
        pastPaySpace
    );
    pastPayItem.replaceChildren(pastPaySpan);
});

var addBeneficiaryVal = withSilentMutations(function(post, beneficiaryValue, currencySymb, csPos, decSymb, currencySpace = "", thousandsSymb = "") {
    const pane = getPayoutPane(post);
    const vertMen = getPayoutMenuItems(pane);
    if (!vertMen.length) return;

    const parent = vertMen[0].parentNode;

    const existingBeneficiary = parent.querySelector('#beneficiary-item');
    if (existingBeneficiary) {
        return;
    }
    const beneficiaryLi = document.createElement('li');
    beneficiaryLi.id = "beneficiary-item";
    const beneficiarySpan = document.createElement('span');

    const effectiveDecSymb = decSymb || ".";
    const { integer, decimal } = formatAmountParts(beneficiaryValue, effectiveDecSymb, thousandsSymb);

    let lang = 'en';
    try {
        if (typeof USER_LANGUAGE !== 'undefined' && USER_LANGUAGE) {
            lang = USER_LANGUAGE;
        } else if (typeof detectUserLanguage === 'function') {
            lang = detectUserLanguage() || 'en';
        }
    } catch (e) {}

    let ben_text;
    try {
        ben_text = getBeneficiaryInLanguage(lang);
    } catch (e) {
        ben_text = getBeneficiaryInLanguage('en');
    }

    console.debug(csPos);
    beneficiarySpan.textContent = ben_text + formatCurrencyAmount(
        integer,
        decimal,
        effectiveDecSymb,
        currencySymb,
        csPos,
        currencySpace
    );
    beneficiaryLi.appendChild(beneficiarySpan);

    const lastItem = vertMen[vertMen.length + CURATION_INDEX];
    parent.insertBefore(beneficiaryLi, lastItem);
});

var updatePayoutValue = withSilentMutations(function() {
    // Match payout panes across feed summaries (#posts_list), full post footers
    // (.PostFull__footer), and comment footers (.Comment__footer).
    const votingPanes = document.querySelectorAll('.Voting__pane');
    votingPanes.forEach(pane => {
        if (pane.querySelector('#past_payout') || pane.querySelector('#beneficiary-item')) {
            return;
        }

        const curationReturns = getPaidPostCurationVal(pane);
        if (!curationReturns) {
            return;
        }

        const curationValue = curationReturns.value;
        const decimalSymbol = curationReturns.decimalSymbol;
        const thousandsSymbol = curationReturns.thousandsSymbol;
        const currencySymbol = curationReturns.currencySymbol;
        const csPosition = curationReturns.currencySymbolPosition;
        const currencySpace = curationReturns.currencySpace;
        const totalValue = 2 * curationValue;

        const authorReturns = getPaidPostAuthorVal(pane);
        if (!authorReturns) {
            return;
        }
        const authorValue = authorReturns.value;

        let beneficiaryValue = parseFloat((curationValue - authorValue).toFixed(2));
        if (beneficiaryValue / totalValue < 0.01 || beneficiaryValue < 0.01) {
            beneficiaryValue = 0.00;
        }

        if (beneficiaryValue === 0 || !beneficiaryValue) {
            return;
        }

        updatePaidPostTotalVal(pane, currencySymbol, csPosition, totalValue, decimalSymbol, currencySpace, thousandsSymbol);
        addBeneficiaryVal(pane, beneficiaryValue, currencySymbol, csPosition, decimalSymbol, currencySpace, thousandsSymbol);
    });
});

if (typeof updatePayoutValue === 'function') {
    updatePayoutValue();
}
