// ====================================================================
// হাত খরচ: গুগল শিট Apps Script কোড (Code.gs)
// ভার্সন: 7.5 (Unified 1-Tab Multi-User Architecture + Scoped 3-Month Forecast)
// প্রতিটি ইউজারের জন্য সম্পূর্ণ ডেটা একটি ট্যাবেই সংরক্ষিত হবে:
// [Entry: A-G] [Budget: I-M] [Category: O-P] [month mapping: R-V] [Tasks: X-AJ] [Users: AL-AQ (+AR meta)] [Upcoming 3 Month: AS-AV] [Bou Gift: AX-AZ] [Pocket Audit: BB-BG] [Bajar List: BI-BM] [Bajar Items: BO-BQ] [Money Plant Settings: BS-BT] [Money Plant Data: BV-BZ]
// কোনো এন্ট্রি ডিলিট করলে শুধুমাত্র সেই কলাম রেঞ্জ ডিলিট হবে, ডানের কলামের ডেটা অক্ষত থাকবে!
// ====================================================================

function doPost(e) {
  e = e || {};
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);
  
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var data = {};
    if (e.postData && e.postData.contents) {
      try {
        data = JSON.parse(e.postData.contents);
      } catch (err) {
        data = (e && e.parameter) ? e.parameter : {};
      }
    } else {
      data = (e && e.parameter) ? e.parameter : {};
    }
    
    var tabName = (data.sheetTab || data.sheet || (e && e.parameter ? (e.parameter.sheetTab || e.parameter.sheet) : '') || 'abujar287').toString().trim();
    var action = (data.action || (e && e.parameter ? e.parameter.action : '') || '').toString().toLowerCase().trim();

    if (action === 'getusers' || action === 'users') {
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        users: readUsersFromRange(ss, true)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // FCM ডিভাইস টোকেন রেজিস্টার / রিফ্রেশ (_FCM_Tokens ট্যাবে সেভ - Supabase ছাড়াই)
    if (action === 'registerfcmtoken' || action === 'savefcmtoken') {
      var fcmSaved = upsertFcmToken_(ss, data);
      return ContentService.createTextOutput(JSON.stringify(fcmSaved))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'unregisterfcmtoken' || action === 'removefcmtoken') {
      var fcmRemoved = unregisterFcmToken_(ss, data);
      return ContentService.createTextOutput(JSON.stringify(fcmRemoved))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'sendtestfcm') {
      var fcmTest = sendTestFcmForTab_(ss, tabName, String(data.deviceId || '').trim());
      return ContentService.createTextOutput(JSON.stringify(fcmTest))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var sheet = getTargetSheet(ss, tabName, action !== 'createtab');
    
    // ১. নতুন ইউজার ট্যাব তৈরি অ্যাকশন (CREATE TAB - যেমন munni)
    if (action === 'createtab') {
      ensureUnifiedTemplateHeaders(sheet);
      seedDefaultCategoriesForNewTab(sheet, ss);
      seedDefaultUpcoming3MonthForNewTab_(sheet, ss);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        message: 'ইউজার শিট ট্যাব প্রস্তুত: ' + sheet.getName()
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ২. ট্রানজ্যাকশন এন্ট্রি রো মুছে ফেলা (DELETE ENTRY - শুধুমাত্র A-G কলাম রেঞ্জ ডিলিট ও শিফট আপ)
    if (action === 'delete' || data.isDelete === true) {
      return handleDeleteEntry(sheet, data, e ? e.parameter : null);
    }
    
    // ৩. ব্যাচ পুশ ব্যাকআপ (PUSH ALL TRANSACTIONS)
    if (action === 'pushall' && Array.isArray(data.transactions)) {
      for (var k = 0; k < data.transactions.length; k++) {
        var t = data.transactions[k];
        insertEntryIfNotExists(sheet, t.id, t.datetime || new Date().toLocaleString(), t.type, t.category, t.date, t.value, t.note || '');
      }
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        message: 'সব ডেটা সেভ হয়েছে',
        sheetTab: sheet.getName()
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    // ৪. ট্রানজ্যাকশন আপডেট (UPDATE ENTRY - শুধুমাত্র A-G কলাম আপডেট)
    if (action === 'update') {
      return handleUpdateEntry(sheet, data);
    }

    // ৫.১ একক ক্যাটাগরি যোগ করা (ADD CATEGORY - O-P কলামে অ্যাপেন্ড)
    if (action === 'addcategory') {
      var cName = String(data.category || '').trim();
      var cType = String(data.type || 'Expense').trim();
      if (cName) {
        insertCategoryIfNotExists(sheet, cType, cName);
      }
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        message: 'ক্যাটাগরি যুক্ত হয়েছে: ' + cName
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.২ নির্দিষ্ট ক্যাটাগরি ডিলিট (DELETE CATEGORY - শুধুমাত্র O-P কলাম ডিলিট)
    if (action === 'deletecategory') {
      handleDeleteCategory(sheet, String(data.category || '').trim());
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        message: 'ক্যাটাগরি ডিলিট হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৩ সব ক্যাটাগরি নিরাপদ সিঙ্ক (SAVE CATEGORIES - O-P কলামে মার্জ বা রিপ্লেস)
    if (action === 'savecategories' || action === 'savecategory') {
      var cats = Array.isArray(data.categories) ? data.categories : [];
      if (data.replace === true) {
        var targetCatType = String(data.type || '').trim();
        var replacedCount = replaceCategoriesInRange(sheet, targetCatType, cats);
        return ContentService.createTextOutput(JSON.stringify({
          result: 'success',
          sheetTab: sheet.getName(),
          message: 'ক্যাটাগরি লিস্ট সম্পূর্ণ আপডেট হয়েছে',
          count: replacedCount
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var addedCount = 0;
      for (var c = 0; c < cats.length; c++) {
        var item = cats[c];
        if (typeof item === 'string') {
          var strName = String(item).trim();
          if (strName && insertCategoryIfNotExists(sheet, data.type || 'Expense', strName)) {
            addedCount++;
          }
        } else if (item && item.category) {
          var cleanName = String(item.category).trim();
          if (cleanName && insertCategoryIfNotExists(sheet, item.type || data.type || 'Expense', cleanName)) {
            addedCount++;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        message: 'ক্যাটাগরি নিরাপদ সিঙ্ক সম্পন্ন',
        added: addedCount
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৪ কাস্টম মান্থ ম্যাপিং ও ডিফল্ট মাস সিঙ্ক (SAVE MAPPINGS - R-V কলামে সেভ)
    if (action === 'savemappings' || action === 'setdefaultmonth' || action === 'updatedefaultmonth') {
      var defaultLabel = parseLabelString(data.defaultMonth || data.defaultLabel || data.default || '').toLowerCase();
      var maps = Array.isArray(data.mappings) ? data.mappings : [];
      var replaceMaps = data.replace === true;

      for (var d = 0; d < maps.length; d++) {
        var mItem = maps[d];
        if (mItem && (mItem.isDefault === true || String(mItem.isDefault).toLowerCase() === 'true' || String(mItem.isDefault).toLowerCase() === 'default' || String(mItem.defaultMonth).toLowerCase() === 'default')) {
          defaultLabel = parseLabelString(mItem.label || '').toLowerCase();
          break;
        }
      }

      if (action === 'setdefaultmonth' || action === 'updatedefaultmonth') {
        if (maps.length > 0) {
          saveMonthMappingsToRange(sheet, maps, defaultLabel, replaceMaps);
        } else if (defaultLabel) {
          setDefaultMonthInRange(sheet, defaultLabel);
        }
      } else {
        saveMonthMappingsToRange(sheet, maps, defaultLabel, replaceMaps);
      }

      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        message: 'মান্থ ম্যাপিং ও বাজেট R-V কলামে সফলভাবে সিঙ্ক হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৫ বাজেট সেভ (SAVE BUDGET - I-M কলামে সেভ ও R-V কলামে মান্থ বাজেট আপডেট)
    if (action === 'savebudget' || action === 'setbudget') {
      var targetMonth = parseLabelString(data.month || data.defaultMonth || (e && e.parameter ? e.parameter.month : '') || '').toLowerCase();
      var budgetVal = Number(data.budget !== undefined ? data.budget : (e && e.parameter ? e.parameter.budget : 0)) || 0;
      
      saveBudgetToRange(sheet, targetMonth, budgetVal, data.categoryRows, data.categoryBudgets);

      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        month: targetMonth,
        budget: budgetVal,
        message: 'বাজেট সফলভাবে I-M কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৬ টাস্ক যোগ ও সিঙ্ক (INSERT TASK - X-AJ কলামে সেভ)
    if (action === 'inserttask' || action === 'addtask') {
      var tId = data.id || ('task_' + Date.now());
      var tTitle = String(data.title || '').trim();
      var tDueDate = formatDateVal(data.dueDate) || String(data.dueDate || '');
      var tDueTime = String(data.dueTime || '09:00').trim();
      var tAmount = Number(data.amount || 0);
      var tCat = String(data.category || 'General').trim();
      var tPriority = String(data.priority || 'medium').trim();
      var tNotes = String(data.notes || '').trim();
      var tStatus = String(data.status || 'pending').trim();
      var tDays = Number(data.reminderDaysBefore || 1);
      var tNotify = (data.autoNotify === true || String(data.autoNotify).toLowerCase() === 'true') ? 'Yes' : 'No';
      var tCreatedBy = String(data.createdBy || sheet.getName()).trim();
      var tCreatedAt = String(data.createdAt || new Date().toISOString()).trim();

      insertTaskToRange(sheet, tId, tTitle, tDueDate, tDueTime, tAmount, tCat, tPriority, tNotes, tStatus, tDays, tNotify, tCreatedBy, tCreatedAt);

      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        id: tId,
        sheetTab: sheet.getName(),
        message: 'টাস্ক সফলভাবে X-AJ কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৭ ইউজার লিস্ট পাওয়া (GET USERS - AL:AQ কলাম থেকে)
    if (action === 'getusers' || action === 'users') {
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        users: readUsersFromRange(ss, true)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৮ ইউজার ডিটেইলস সংরক্ষণ (SAVE USER - AL:AQ কলামে)
    if (action === 'saveuser') {
      saveUserToRange(ss, data);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        message: 'ইউজার ডিটেইলস সফলভাবে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৮.১ ইউজার ডিলিট করা (DELETE USER - শুধুমাত্র abujar287 এর AL:AQ কলাম থেকে)
    if (action === 'deleteuser') {
      return handleDeleteUserFromRange(ss, data, e ? e.parameter : null);
    }

    // ৫.৭ টাস্ক আপডেট (UPDATE TASK - X-AJ কলামে আপডেট)
    if (action === 'updatetask') {
      return handleUpdateTaskRange(sheet, data);
    }

    // ৫.৮ টাস্ক ডিলিট (DELETE TASK - শুধুমাত্র X-AJ কলাম ডিলিট ও শিফট আপ)
    if (action === 'deletetask') {
      return handleDeleteTaskRange(sheet, data, e ? e.parameter : null);
    }

    // ৫.৮.২ সব নন-সুপার-অ্যাডমিন ইউজারের ডিফল্ট আগামী ৩ মাসের পূর্বাভাস ট্যাব সিঙ্ক
    if (action === 'syncuserpermissions' || action === 'syncnonadminforecasttabs') {
      var syncedPermCount = syncNonAdminForecastTabs(ss);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        updatedCount: syncedPermCount,
        users: readUsersFromRange(ss, false),
        message: 'নন-সুপার-অ্যাডমিন ইউজারদের Next 3 Month Forecast ট্যাব সিঙ্ক সম্পন্ন'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৯ আগামী ৩ মাসের প্ল্যান রিড (GET UPCOMING 3 MONTH)
    if (action === 'getupcoming3month' || action === 'getforecast') {
      var isSimGet = isSimplifiedUpcoming3MonthContext_(ss, sheet, data);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        isSimplified: isSimGet,
        upcoming3Month: readUpcoming3MonthFromRange(sheet, ss, data)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.৯.১ আগামী ৩ মাসের প্ল্যান সেভ (SAVE UPCOMING 3 MONTH - AS2:AV কলামে ফর্মুলাসহ সেভ)
    if (action === 'saveupcoming3month' || action === 'upcoming3month' || action === 'saveforecast') {
      var isSimSave = isSimplifiedUpcoming3MonthContext_(ss, sheet, data);
      saveUpcoming3MonthToRange(sheet, data, ss);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        isSimplified: isSimSave,
        upcoming3Month: readUpcoming3MonthFromRange(sheet, ss, data),
        message: 'আগামী ৩ মাসের প্ল্যান AS2:AV কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.১০ বউ গিফট ডেটা সেভ (SAVE BOU GIFT - শুধুমাত্র Super Admin ট্যাবে AX:AZ কলামে সেভ)
    if (action === 'savebougift' || action === 'bougift') {
      if (isSimplifiedUpcoming3MonthContext_(ss, sheet, data)) {
        return ContentService.createTextOutput(JSON.stringify({
          result: 'forbidden',
          sheetTab: sheet.getName(),
          message: 'Bou Gift শুধুমাত্র Super Admin ট্যাবের জন্য নির্ধারিত'
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var bouRows = Array.isArray(data.bouGift) ? data.bouGift : (Array.isArray(data.rows) ? data.rows : []);
      saveBouGiftToRange(sheet, bouRows);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        message: 'বউ গিফট ডেটা AX:AZ কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.১২ পকেট ব্যালেন্স অডিট সেভ (SAVE POCKET AUDIT - BB:BG কলামে সেভ)
    if (action === 'savepocketaudit' || action === 'pocketaudit') {
      var auditMonth = String(data.month || '_default').trim() || '_default';
      savePocketAuditToRange(sheet, auditMonth, data.metrics || data);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        month: auditMonth,
        message: 'পকেট অডিট ডেটা BB:BG কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.১৩ বাজার লিস্ট সেভ (SAVE BAJAR LIST - BI:BM কলামে তারিখভিত্তিক ও Total ফর্মুলাসহ সেভ)
    if (action === 'savebajarlist' || action === 'bajarlist') {
      var bItems = Array.isArray(data.items) ? data.items : [];
      saveBajarListToRange(sheet, bItems);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        count: bItems.length,
        message: 'বাজার লিস্ট BI:BM কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.১৩.১ ৩৬৫ মানি প্ল্যান্ট স্টার্ট ডেট সেভ (SAVE MONEY PLANT START DATE - BS:BT কলামে সেভ)
    if (action === 'savemoneyplantstartdate' || action === 'moneyplantstartdate') {
      var savedMpStartDate = saveMoneyPlantStartDateToRange(sheet, data.startDate);
      return ContentService.createTextOutput(JSON.stringify({
        result: savedMpStartDate ? 'success' : 'error',
        sheetTab: sheet.getName(),
        startDate: savedMpStartDate,
        message: savedMpStartDate
          ? '365 Money Plant স্টার্ট ডেট BS:BT কলামে সেভ হয়েছে'
          : 'সঠিক স্টার্ট ডেট পাওয়া যায়নি'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.১৩.২ ৩৬৫ মানি প্ল্যান্ট দিনভিত্তিক ডেটা সেভ (SAVE SINGLE DAY - BV:BZ কলামে সেভ)
    if (action === 'savemoneyplantday' || action === 'paymoneyplantday') {
      var mpDay = parseInt(data.day, 10) || 0;
      var mpDate = formatDateVal(data.date) || String(data.date || '').trim();
      var mpAmount = Number(data.amount !== undefined ? data.amount : mpDay) || mpDay;
      var mpStatus = String(data.status || 'Paid').trim();
      var mpTxId = String(data.txId || data.id || '').trim();
      if (mpDay >= 1 && mpDay <= 365 && mpDate) {
        upsertMoneyPlantDayToRange(sheet, mpDay, mpDate, mpAmount, mpStatus, mpTxId);
      }
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        day: mpDay,
        date: mpDate,
        amount: mpAmount,
        message: '365 Money Plant ডেটা BV:BZ কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.১৩.৩ ৩৬৫ মানি প্ল্যান্ট দিন ডিলিট/আনডু (DELETE SINGLE DAY - শুধুমাত্র BV:BZ কলাম ডিলিট ও শিফট আপ)
    if (action === 'deletemoneyplantday' || action === 'undomoneyplantday') {
      var delMpDay = parseInt(data.day, 10) || 0;
      var delMpTxId = String(data.txId || data.id || '').trim();
      var deletedMp = deleteMoneyPlantDayFromRange(sheet, delMpDay, delMpTxId);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        deleted: deletedMp,
        message: '365 Money Plant ডেটা BV:BZ কলাম থেকে মুছে ফেলা হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.১৩.৪ ৩৬৫ মানি প্ল্যান্ট সম্পূর্ণ ডেটা সিঙ্ক (SAVE ALL DAYS - BV:BZ কলামে সেভ)
    if (action === 'savemoneyplantdata' || action === 'moneyplantdata') {
      var mpDays = Array.isArray(data.days) ? data.days : (Array.isArray(data.items) ? data.items : []);
      saveMoneyPlantDataToRange(sheet, mpDays);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        count: mpDays.length,
        message: '365 Money Plant ডেটা তালিকা BV:BZ কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ৫.১৪ কাস্টম বাজার আইটেম সেভ (SAVE BAJAR ITEMS - BO:BQ কলামে সেভ)
    if (action === 'savebajaritems' || action === 'savebajarcatalog' || action === 'addbajaritem') {
      var catalogItems = [];
      if (action === 'addbajaritem') {
        catalogItems = readBajarCatalogFromRange(sheet);
        if (data.product) {
          catalogItems.unshift({
            category: String(data.category || 'Grocery').trim(),
            product: String(data.product || '').trim(),
            unit: String(data.unit || 'pcs').trim()
          });
        }
      } else {
        catalogItems = Array.isArray(data.items) ? data.items : [];
      }
      saveBajarCatalogToRange(sheet, catalogItems);
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        sheetTab: sheet.getName(),
        count: catalogItems.length,
        message: 'কাস্টম বাজার আইটেম BO:BQ কলামে সেভ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    // ৬. নতুন ট্রানজ্যাকশন যোগ করা (INSERT ENTRY - A-G কলামে অ্যাপেন্ড)
    if (action === 'insert' || action === 'add' || action === 'create') {
      var id = data.id || ('ID-' + Date.now());
      var datetime = data.datetime || (new Date().toLocaleString());
      var type = data.type || 'Expense';
      var category = data.category || 'General';
      var date = data.date || (new Date().toISOString().split('T')[0]);
      var value = Number(data.value || 0);
      var note = data.note || '';
      
      insertEntryIfNotExists(sheet, id, datetime, type, category, date, value, note);
      
      return ContentService.createTextOutput(JSON.stringify({
        result: 'success',
        id: id,
        sheetTab: sheet.getName(),
        message: 'এন্ট্রি সফলভাবে A-G কলামে যোগ হয়েছে'
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    return ContentService.createTextOutput(JSON.stringify({ result: 'unknown_action', sheetTab: sheet.getName() }))
      .setMimeType(ContentService.MimeType.JSON);
      
  } finally {
    lock.releaseLock();
  }
}

// GET রিকোয়েস্ট হ্যান্ডলার
function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var params = (e && e.parameter) ? e.parameter : {};
  var tabName = (params.sheetTab || params.sheet || 'abujar287').toString().trim();
  var action = (params.action || '').toString().toLowerCase().trim();

  // ১.৫ ইউজার লিস্ট ও ডিলিট
  if (action === 'getusers' || action === 'users') {
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      users: readUsersFromRange(ss, true)
    })).setMimeType(ContentService.MimeType.JSON);
  }
  if (action === 'deleteuser') {
    return handleDeleteUserFromRange(ss, params, params);
  }
  if (action === 'getfcmstatus') {
    return ContentService.createTextOutput(JSON.stringify(getFcmStatus_(ss, tabName)))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // ১.৫.১ নন-সুপার-অ্যাডমিন ইউজারদের ডিফল্ট Next 3 Month Forecast ট্যাব সিঙ্ক
  if (action === 'syncuserpermissions' || action === 'syncnonadminforecasttabs') {
    var syncedCountGet = syncNonAdminForecastTabs(ss);
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      updatedCount: syncedCountGet,
      users: readUsersFromRange(ss, false),
      message: 'নন-সুপার-অ্যাডমিন ইউজারদের Next 3 Month Forecast ট্যাব সিঙ্ক সম্পন্ন'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var isFullSync = (action === '' || action === 'getdetails');
  var sheet = getTargetSheet(ss, tabName, !isFullSync && action !== 'createtab');
  
  // ১. ট্যাব তৈরি
  if (action === 'createtab') {
    ensureUnifiedTemplateHeaders(sheet);
    seedDefaultCategoriesForNewTab(sheet, ss);
    seedDefaultUpcoming3MonthForNewTab_(sheet, ss);
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      sheetTab: sheet.getName(),
      message: 'ইউজার শিট ট্যাব প্রস্তুত'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ২. ট্রানজ্যাকশন ডিলিট (GET সাপোর্ট - শুধুমাত্র A-G কলাম ডিলিট)
  if (action === 'delete') {
    return handleDeleteEntry(sheet, params, params);
  }

  // ৩. GET এর মাধ্যমে এন্ট্রি ইনসার্ট
  if (action === 'insert' || action === 'add' || action === 'create') {
    var id = params.id || ('ID-' + Date.now());
    var datetime = params.datetime || (new Date().toLocaleString());
    var type = params.type || 'Expense';
    var category = params.category || 'General';
    var date = params.date || (new Date().toISOString().split('T')[0]);
    var value = Number(params.value || 0);
    var note = params.note || '';
    
    insertEntryIfNotExists(sheet, id, datetime, type, category, date, value, note);
    
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      id: id,
      sheetTab: sheet.getName(),
      message: 'এন্ট্রি সফলভাবে যোগ হয়েছে'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ৪. এন্ট্রি আপডেট
  if (action === 'update') {
    return handleUpdateEntry(sheet, params);
  }

  // ৫. টাস্ক ডিলিট
  if (action === 'deletetask') {
    return handleDeleteTaskRange(sheet, params, params);
  }

  // ৬. নির্দিষ্ট মাসের বাজেট সেভ (GET পিন সাপোর্ট)
  if (action === 'savebudget' || action === 'setbudget') {
    var targetMonth = parseLabelString(params.month || params.defaultMonth || params.default || '').toLowerCase();
    var budgetVal = Number(params.budget || 0) || 0;
    saveBudgetToRange(sheet, targetMonth, budgetVal);
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      sheetTab: sheet.getName(),
      month: targetMonth,
      budget: budgetVal,
      message: 'বাজেট সফলভাবে সেট হয়েছে: ' + budgetVal
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ৭. কাস্টম মান্থ ডিফল্ট সেট (GET পিন সাপোর্ট)
  if (action === 'setdefaultmonth' || action === 'updatedefaultmonth') {
    var targetDef = parseLabelString(params.defaultMonth || params.defaultLabel || params.default || params.month || '').toLowerCase();
    setDefaultMonthInRange(sheet, targetDef);
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      sheetTab: sheet.getName(),
      defaultMonth: targetDef,
      message: 'ডিফল্ট মাস সেট হয়েছে'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ৮. ক্যাটাগরি যোগ ও ডিলিট (GET সাপোর্ট)
  if (action === 'addcategory') {
    var cName = String(params.category || '').trim();
    var cType = String(params.type || 'Expense').trim();
    if (cName) insertCategoryIfNotExists(sheet, cType, cName);
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      sheetTab: sheet.getName(),
      message: 'ক্যাটাগরি যুক্ত হয়েছে: ' + cName
    })).setMimeType(ContentService.MimeType.JSON);
  }
  if (action === 'deletecategory') {
    handleDeleteCategory(sheet, String(params.category || '').trim());
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      sheetTab: sheet.getName(),
      message: 'ক্যাটাগরি ডিলিট হয়েছে'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ৮.১ আগামী ৩ মাসের প্ল্যান রিড (GET UPCOMING 3 MONTH)
  if (action === 'getupcoming3month' || action === 'getforecast') {
    var isSimGetAction = isSimplifiedUpcoming3MonthContext_(ss, sheet, params);
    return ContentService.createTextOutput(JSON.stringify({
      result: 'success',
      sheetTab: sheet.getName(),
      isSimplified: isSimGetAction,
      upcoming3Month: readUpcoming3MonthFromRange(sheet, ss, params)
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ৯. নির্দিষ্ট ইউজারের সব ডেটা (Transactions, Budget, Categories, Month Mappings, Tasks, Users, Upcoming 3 Month) পড়া
  var isSimplifiedSync = isSimplifiedUpcoming3MonthContext_(ss, sheet, params);
  var txData = readEntriesFromRange(sheet);
  var catData = readCategoriesFromRange(sheet, ss);
  var mapData = readMonthMappingsFromRange(sheet, ss);
  var budgetData = readBudgetsFromRange(sheet, ss);
  var taskData = readTasksFromRange(sheet, ss);
  var userData = readUsersFromRange(ss, false);
  var upcoming3MData = readUpcoming3MonthFromRange(sheet, ss, params);
  var bouGiftData = isSimplifiedSync ? [] : readBouGiftFromRange(sheet);
  var pocketAuditData = readPocketAuditFromRange(sheet);
  var bajarListData = readBajarListFromRange(sheet);
  var bajarCatalogData = readBajarCatalogFromRange(sheet);
  var moneyPlantStartDate = readMoneyPlantStartDateFromRange(sheet);
  var moneyPlantData = readMoneyPlantDataFromRange(sheet);

  return ContentService.createTextOutput(JSON.stringify({
    result: 'success',
    sheetTab: sheet.getName(),
    transactions: txData,
    categories: catData,
    monthMappings: mapData,
    categoryBudgets: budgetData,
    tasks: taskData,
    users: userData,
    upcoming3Month: upcoming3MData,
    bouGift: bouGiftData,
    pocketAudit: pocketAuditData,
    bajarList: bajarListData,
    bajarCatalog: bajarCatalogData,
    moneyPlantStartDate: moneyPlantStartDate,
    moneyPlantData: moneyPlantData,
    count: txData.length
  })).setMimeType(ContentService.MimeType.JSON);
}

// ====================================================================
// শিট ও টেমপ্লেট হেল্পার ফাংশন
// ====================================================================

function getTargetSheet(ss, tabName, skipHeaderCheck) {
  var name = tabName ? String(tabName).trim() : 'abujar287';
  if (!name) name = 'abujar287';
  
  var target = ss.getSheetByName(name);
  if (target) {
    if (!skipHeaderCheck) ensureUnifiedTemplateHeaders(target);
    return target;
  }
  
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().trim().toLowerCase() === name.toLowerCase()) {
      if (!skipHeaderCheck) ensureUnifiedTemplateHeaders(sheets[i]);
      return sheets[i];
    }
  }
  
  try {
    target = ss.insertSheet(name);
    createUnifiedTemplate(target);
    return target;
  } catch (err) {
    return ss.getActiveSheet();
  }
}

function createUnifiedTemplate(sheet) {
  if (sheet.getMaxColumns() < 58) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 58 - sheet.getMaxColumns());
  }

  // Row 1: Merged Section Headers
  sheet.getRange(1, 1, 1, 7).merge().setValue('Entry').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(1, 9, 1, 5).merge().setValue('Budget').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(1, 15, 1, 2).merge().setValue('Category').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(1, 18, 1, 5).merge().setValue('month mapping').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(1, 24, 1, 13).merge().setValue('Tasks').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(1, 38, 1, 6).merge().setValue('User Details').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(1, 45, 1, 4).merge().setValue('Upcoming 3 Month').setFontWeight('bold').setHorizontalAlignment('center');

  // Row 2: Column Names
  sheet.getRange(2, 1, 1, 7).setValues([['id', 'datetime', 'type', 'category', 'date', 'value', 'note']])
    .setFontWeight('bold').setHorizontalAlignment('center');
  
  sheet.getRange(2, 9, 1, 5).setValues([['Mapping Month', 'Category', 'Budget', 'Spend', 'Remain']])
    .setFontWeight('bold').setHorizontalAlignment('center');

  sheet.getRange(2, 15, 1, 2).setValues([['type', 'category']])
    .setFontWeight('bold').setHorizontalAlignment('center');

  sheet.getRange(2, 18, 1, 5).setValues([['Start Date', 'End Date', 'Mapping Month', 'default month', 'Budget']])
    .setFontWeight('bold').setHorizontalAlignment('center');

  sheet.getRange(2, 24, 1, 13).setValues([['ID', 'Title', 'Due Date', 'Due Time', 'Amount', 'Category', 'Priority', 'Notes', 'Status', 'Reminder Days', 'Auto Notify', 'Created By', 'Created At']])
    .setFontWeight('bold').setHorizontalAlignment('center');

  sheet.getRange(2, 38, 1, 6).setValues([['Full Name', 'username', 'password', 'sheet tab name', 'role', 'access tab']])
    .setFontWeight('bold').setHorizontalAlignment('center');

  sheet.getRange(2, 45, 1, 4).setValues([['Category', '', '', '']])
    .setFontWeight('bold').setHorizontalAlignment('center');

  sheet.setFrozenRows(2);
  sheet.getRange(1, 1, 2, 43).setBorder(true, true, true, true, true, true);
  sheet.getRange(1, 45, 2, 4).setBorder(true, true, true, true, true, true);
  ensureBouGiftHeaders(sheet);
  ensurePocketAuditHeaders(sheet);
  ensureBajarListHeaders(sheet);
  ensureBajarCatalogHeaders(sheet);
  ensureMoneyPlantHeaders(sheet);
  
  try {
    sheet.getRange(1, 1, Math.max(sheet.getMaxRows(), 50), 1).setNumberFormat('@');
    sheet.getRange(1, 5, Math.max(sheet.getMaxRows(), 50), 1).setNumberFormat('@');
    sheet.getRange(1, 24, Math.max(sheet.getMaxRows(), 50), 1).setNumberFormat('@');
    sheet.getRange(1, 26, Math.max(sheet.getMaxRows(), 50), 1).setNumberFormat('@');
  } catch (e) {}
}

function ensureBouGiftHeaders(sheet) {
  if (sheet.getMaxColumns() < 52) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 52 - sheet.getMaxColumns());
  }
  var bouHdr = String(sheet.getRange(1, 50).getValue() || '').trim().toLowerCase();
  var bouSub = String(sheet.getRange(6, 50).getValue() || '').trim().toLowerCase();
  if (bouHdr !== 'bou gift' || bouSub !== 'month') {
    try { sheet.getRange(1, 50, 1, 3).breakApart(); } catch (e) {}
    sheet.getRange(1, 50, 1, 3).merge().setValue('Bou Gift').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, 50, 3, 2).setValues([
      ['Total Amount', '=SUM(AY7:AY)'],
      ['Give', '=SUM(AZ7:AZ)'],
      ['Due', '=AY2-AY3']
    ]).setFontWeight('bold');
    sheet.getRange(6, 50, 1, 3).setValues([['Month', 'Budget', 'Give']])
      .setFontWeight('bold').setHorizontalAlignment('center');
    try {
      sheet.getRange(2, 51, 3, 1).setNumberFormat('#,##0');
      sheet.getRange(1, 50, 4, 3).setBorder(true, true, true, true, true, true);
      sheet.getRange(6, 50, 1, 3).setBorder(true, true, true, true, true, true);
    } catch (e) {}
  }
}

function ensurePocketAuditHeaders(sheet) {
  if (sheet.getMaxColumns() < 59) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 59 - sheet.getMaxColumns());
  }
  var r1 = String(sheet.getRange(1, 54).getValue() || '').trim();
  var r2 = String(sheet.getRange(2, 54).getValue() || '').trim();
  if (!r1 && !r2) {
    try { sheet.getRange(1, 54, 1, 6).breakApart(); } catch (e) {}
    sheet.getRange(1, 54, 1, 6).merge().setValue('Pocket Audit').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, 54, 1, 6).setValues([['Month', 'Bank', 'Bkash', 'Nagad', 'Cash', 'Wallet']])
      .setFontWeight('bold').setHorizontalAlignment('center');
    try {
      sheet.getRange(1, 54, 2, 6).setBorder(true, true, true, true, true, true);
    } catch (e) {}
  }
}

function ensureUnifiedTemplateHeaders(sheet) {
  var row1Val = sheet.getRange(1, 1).getValue();
  var row2Val = sheet.getRange(2, 1).getValue();
  
  if (!row1Val || !row2Val || String(row1Val).toLowerCase() !== 'entry' || String(row2Val).toLowerCase() !== 'id') {
    createUnifiedTemplate(sheet);
    return;
  }

  if (sheet.getMaxColumns() < 52) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 52 - sheet.getMaxColumns());
  }
  var u3Header = sheet.getRange(1, 45).getValue();
  if (!u3Header || String(u3Header).toLowerCase() !== 'upcoming 3 month') {
    sheet.getRange(1, 45, 1, 4).merge().setValue('Upcoming 3 Month').setFontWeight('bold').setHorizontalAlignment('center');
    var u3Col2 = sheet.getRange(2, 45).getValue();
    if (!u3Col2) {
      sheet.getRange(2, 45, 1, 4).setValues([['Category', '', '', '']]).setFontWeight('bold').setHorizontalAlignment('center');
    }
    try {
      sheet.getRange(1, 45, 2, 4).setBorder(true, true, true, true, true, true);
    } catch (e) {}
  }
  ensureBouGiftHeaders(sheet);
  ensurePocketAuditHeaders(sheet);
  ensureBajarListHeaders(sheet);
  ensureBajarCatalogHeaders(sheet);
  ensureMoneyPlantHeaders(sheet);
}

function getNextEmptyRowInRange(sheet, startCol, numCols) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 3;
  
  var values = sheet.getRange(3, startCol, Math.max(lastRow - 2, 1), numCols).getValues();
  for (var r = 0; r < values.length; r++) {
    var isEmpty = true;
    for (var c = 0; c < numCols; c++) {
      if (values[r][c] !== '' && values[r][c] !== null && values[r][c] !== undefined) {
        isEmpty = false;
        break;
      }
    }
    if (isEmpty) {
      return r + 3;
    }
  }
  return values.length + 3;
}

// ----------------------------------------------------
// ১. ENTRY ফাংশনস (A-G কলাম, Cols 1-7)
// ----------------------------------------------------

function insertEntryIfNotExists(sheet, id, datetime, type, category, date, value, note) {
  var cleanId = String(id).trim();
  var lastRow = sheet.getLastRow();
  var targetRow = 3;

  if (lastRow >= 3) {
    var rows = sheet.getRange(3, 1, lastRow - 2, 7).getValues();
    var firstEmptyRow = -1;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (String(r[0] || '').trim() === cleanId) {
        return;
      }
      if (firstEmptyRow === -1) {
        var isEmpty = true;
        for (var c = 0; c < 7; c++) {
          if (r[c] !== '' && r[c] !== null && r[c] !== undefined) {
            isEmpty = false;
            break;
          }
        }
        if (isEmpty) firstEmptyRow = i + 3;
      }
    }
    targetRow = firstEmptyRow !== -1 ? firstEmptyRow : (rows.length + 3);
  }

  sheet.getRange(targetRow, 1, 1, 7).setValues([[
    String(id),
    String(datetime),
    String(type),
    String(category),
    formatDateVal(date),
    Number(value) || 0,
    String(note || '')
  ]]);

  var mpDayNum = parseMoneyPlantDayFromNote(note);
  if (mpDayNum > 0) {
    var mpEntryDate = formatDateVal(date) || String(date || '').trim();
    var mpEntryAmt = Math.abs(Number(value) || 0) || mpDayNum;
    if (mpEntryDate) {
      upsertMoneyPlantDayToRange(sheet, mpDayNum, mpEntryDate, mpEntryAmt, 'Paid', String(id));
    }
  }
}

function handleUpdateEntry(sheet, data) {
  var id = String(data.id || '').trim();
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3) {
    var ids = sheet.getRange(3, 1, lastRow - 2, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === id) {
        var r = i + 3;
        var updatedDate = formatDateVal(data.date);
        var updatedVal = Number(data.value || 0);
        var updatedNote = String(data.note || '');
        sheet.getRange(r, 2, 1, 6).setValues([[
          String(data.datetime || new Date().toLocaleString()),
          String(data.type || 'Expense'),
          String(data.category || ''),
          updatedDate,
          updatedVal,
          updatedNote
        ]]);

        var mpDayNum = parseMoneyPlantDayFromNote(updatedNote);
        if (mpDayNum > 0 && updatedDate) {
          upsertMoneyPlantDayToRange(sheet, mpDayNum, updatedDate, Math.abs(updatedVal) || mpDayNum, 'Paid', id);
        } else {
          deleteMoneyPlantDayFromRange(sheet, 0, id);
        }

        return ContentService.createTextOutput(JSON.stringify({
          result: 'success',
          sheetTab: sheet.getName(),
          message: 'এন্ট্রি আপডেট সম্পন্ন'
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
  }
  return ContentService.createTextOutput(JSON.stringify({
    result: 'not_found',
    sheetTab: sheet.getName()
  })).setMimeType(ContentService.MimeType.JSON);
}

function handleDeleteEntry(sheet, data, params) {
  var idToDelete = String(data.id || (params ? params.id : '') || '').trim();
  var lastRow = sheet.getLastRow();
  
  if (lastRow >= 3) {
    var vals = sheet.getRange(3, 1, lastRow - 2, 7).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      var rowId = String(vals[i][0] || '').trim();
      var isMatch = false;
      
      if (idToDelete && rowId === idToDelete) {
        isMatch = true;
      } else if (!idToDelete && data.date && data.value) {
        if (formatDateVal(vals[i][4]) === formatDateVal(data.date) && Math.abs(Number(vals[i][5])) === Math.abs(Number(data.value))) {
          isMatch = true;
        }
      }
      
      if (isMatch) {
        var rowNumber = i + 3;
        var deletedNote = String(vals[i][6] || '');
        var deletedMpDay = parseMoneyPlantDayFromNote(deletedNote);
        // শুধুমাত্র কলাম A-G ডিলিট ও শিফট আপ, ডানের সব কলাম সম্পূর্ণ অক্ষত!
        sheet.getRange(rowNumber, 1, 1, 7).deleteCells(SpreadsheetApp.Dimension.ROWS);

        if (rowId || deletedMpDay > 0) {
          deleteMoneyPlantDayFromRange(sheet, deletedMpDay, rowId);
        }
        
        return ContentService.createTextOutput(JSON.stringify({
          result: 'success',
          sheetTab: sheet.getName(),
          message: 'এন্ট্রি সফলভাবে ডিলিট হয়েছে (A-G কলাম রেঞ্জ)',
          row: rowNumber
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
  }
  
  return ContentService.createTextOutput(JSON.stringify({
    result: 'not_found',
    sheetTab: sheet.getName(),
    message: 'এন্ট্রি খুঁজে পাওয়া যায়নি'
  })).setMimeType(ContentService.MimeType.JSON);
}

function readEntriesFromRange(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 3) return [];
  
  var rows = sheet.getRange(3, 1, lastRow - 2, 7).getValues();
  var list = [];
  
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0] && !r[1] && !r[2] && !r[3] && !r[4] && !r[5] && !r[6]) continue;
    
    var txDate = formatDateVal(r[4]);
    var typeStr = String(r[2] || '').toLowerCase();
    var isIncome = typeStr.indexOf('income') !== -1 || typeStr.indexOf('আয়') !== -1 || typeStr.indexOf('আয়') !== -1;
    list.push({
      id: String(r[0] || ('row-' + (i + 3))),
      rowNumber: i + 3,
      datetime: String(r[1] || ''),
      type: isIncome ? 'Income' : 'Expense',
      category: String(r[3] || 'General').trim(),
      date: txDate,
      value: Number(String(r[5] || 0).replace(/,/g, '')) || 0,
      note: (r[6] !== null && r[6] !== undefined) ? String(r[6]).trim() : ''
    });
  }
  return list;
}

// ----------------------------------------------------
// ২. BUDGET ফাংশনস (I-M কলাম, Cols 9-13)
// ----------------------------------------------------

function saveBudgetToRange(sheet, monthLabel, totalBudget, catRows, catBudgets) {
  var cleanMonth = parseLabelString(monthLabel);
  var cleanMonthKey = cleanMonth.toLowerCase().replace(/[^a-z0-9]/g, '');
  
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3) {
    var mapVals = sheet.getRange(3, 18, lastRow - 2, 5).getValues();
    for (var m = 0; m < mapVals.length; m++) {
      var l = parseLabelString(mapVals[m][2]).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (l && cleanMonthKey && (l === cleanMonthKey || l.indexOf(cleanMonthKey) !== -1 || cleanMonthKey.indexOf(l) !== -1)) {
        sheet.getRange(m + 3, 22).setValue(totalBudget);
        break;
      }
    }
  }
  
  var rowsToProcess = [];
  if (Array.isArray(catRows) && catRows.length > 0) {
    for (var i = 0; i < catRows.length; i++) {
      var item = catRows[i];
      if (item && item.category) {
        rowsToProcess.push({
          category: String(item.category).trim(),
          budget: Number(item.budget) || 0,
          spend: Number(item.spend) || 0,
          remain: Number(item.remain !== undefined ? item.remain : ((Number(item.budget) || 0) - (Number(item.spend) || 0))) || 0
        });
      }
    }
  } else if (catBudgets && typeof catBudgets === 'object') {
    var keys = Object.keys(catBudgets);
    for (var k = 0; k < keys.length; k++) {
      var amt = Number(catBudgets[keys[k]]) || 0;
      if (amt > 0) {
        rowsToProcess.push({ category: keys[k], budget: amt, spend: 0, remain: amt });
      }
    }
  }
  
  if (rowsToProcess.length > 0) {
    var lastR = sheet.getLastRow();
    var existingMap = {};
    if (lastR >= 3) {
      var bVals = sheet.getRange(3, 9, lastR - 2, 5).getValues();
      for (var b = 0; b < bVals.length; b++) {
        var mKey = parseLabelString(bVals[b][0]).toLowerCase().replace(/[^a-z0-9]/g, '');
        var cKey = String(bVals[b][1] || '').trim().toLowerCase();
        if (mKey && cKey) {
          existingMap[mKey + '___' + cKey] = b + 3;
        }
      }
    }
    
    for (var p = 0; p < rowsToProcess.length; p++) {
      var proc = rowsToProcess[p];
      var lookup = cleanMonthKey + '___' + proc.category.toLowerCase();
      var targetR = existingMap[lookup];
      
      if (targetR) {
        sheet.getRange(targetR, 11, 1, 3).setValues([[proc.budget, proc.spend, proc.remain]]);
      } else {
        var newR = getNextEmptyRowInRange(sheet, 9, 5);
        sheet.getRange(newR, 9, 1, 5).setValues([[cleanMonth, proc.category, proc.budget, proc.spend, proc.remain]]);
        existingMap[lookup] = newR;
      }
    }
  }
}

function readBudgetsFromRange(sheet, ss) {
  var budgets = {};
  var lastRow = sheet.getLastRow();
  
  if (lastRow >= 3) {
    var vals = sheet.getRange(3, 9, lastRow - 2, 5).getValues();
    for (var i = 0; i < vals.length; i++) {
      var m = parseLabelString(vals[i][0]);
      var cat = String(vals[i][1] || '').trim();
      var val = Number(vals[i][2]) || 0;
      if (m && cat) {
        if (!budgets[m]) budgets[m] = {};
        budgets[m][cat] = val;
      }
    }
  }
  return budgets;
}

// ----------------------------------------------------
// ৩. CATEGORY ফাংশনস (O-P কলাম, Cols 15-16)
// ----------------------------------------------------

function insertCategoryIfNotExists(sheet, type, category) {
  var clean = String(category || '').trim();
  if (!clean) return false;
  
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3) {
    var cVals = sheet.getRange(3, 15, lastRow - 2, 2).getValues();
    for (var i = 0; i < cVals.length; i++) {
      if (String(cVals[i][1] || '').trim().toLowerCase() === clean.toLowerCase()) {
        return false;
      }
    }
  }
  
  var targetR = getNextEmptyRowInRange(sheet, 15, 2);
  sheet.getRange(targetR, 15, 1, 2).setValues([[type || 'Expense', clean]]);
  return true;
}

function handleDeleteCategory(sheet, categoryName) {
  var clean = String(categoryName || '').trim().toLowerCase();
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3 && clean) {
    var cVals = sheet.getRange(3, 15, lastRow - 2, 2).getValues();
    for (var i = cVals.length - 1; i >= 0; i--) {
      if (String(cVals[i][1] || '').trim().toLowerCase() === clean) {
        sheet.getRange(i + 3, 15, 1, 2).deleteCells(SpreadsheetApp.Dimension.ROWS);
      }
    }
  }
}

function replaceCategoriesInRange(sheet, targetType, categoriesInput) {
  var lastRow = sheet.getLastRow();
  var preserved = [];
  var targetLower = String(targetType || '').trim().toLowerCase();

  if (targetLower && lastRow >= 3) {
    var existing = sheet.getRange(3, 15, lastRow - 2, 2).getValues();
    for (var i = 0; i < existing.length; i++) {
      var rType = String(existing[i][0] || 'Expense').trim();
      var rCat = String(existing[i][1] || '').trim();
      if (rCat && rType.toLowerCase() !== targetLower) {
        preserved.push([rType, rCat]);
      }
    }
  }

  var updated = [];
  if (Array.isArray(categoriesInput)) {
    for (var j = 0; j < categoriesInput.length; j++) {
      var rawItem = categoriesInput[j];
      if (typeof rawItem === 'string') {
        var nameStr = rawItem.trim();
        if (nameStr) {
          updated.push([targetType || 'Expense', nameStr]);
        }
      } else if (rawItem && rawItem.category) {
        var nameObj = String(rawItem.category).trim();
        if (nameObj) {
          updated.push([String(rawItem.type || targetType || 'Expense').trim(), nameObj]);
        }
      }
    }
  }

  var combined = preserved.concat(updated);
  if (combined.length > 0) {
    sheet.getRange(3, 15, combined.length, 2).setValues(combined);
  }
  var clearStart = 3 + combined.length;
  if (lastRow >= clearStart) {
    sheet.getRange(clearStart, 15, lastRow - clearStart + 1, 2).clearContent();
  }
  return combined.length;
}

function readCategoriesFromRange(sheet, ss) {
  var cats = [];
  var lastRow = sheet.getLastRow();
  var seen = {};
  
  if (lastRow >= 3) {
    var vals = sheet.getRange(3, 15, lastRow - 2, 2).getValues();
    for (var i = 0; i < vals.length; i++) {
      var cType = String(vals[i][0] || 'Expense').trim();
      var cName = String(vals[i][1] || '').trim();
      if (cName && !seen[cType.toLowerCase() + '___' + cName.toLowerCase()]) {
        seen[cType.toLowerCase() + '___' + cName.toLowerCase()] = true;
        cats.push({ type: cType, category: cName });
      }
    }
  }

  return cats;
}

function seedDefaultCategoriesForNewTab(sheet, ss) {
  if (!sheet) return;
  if (sheet.getName().trim().toLowerCase() === 'abujar287') return;
  var existing = readCategoriesFromRange(sheet, ss);
  if (existing && existing.length > 0) return;

  var defaultRows = [
    ['Income', 'Salary'],
    ['Income', 'Previous Month Arrears'],
    ['Income', 'Others Income'],
    ['Expense', 'Bazar'],
    ['Expense', 'Personal'],
    ['Expense', 'Others Expense'],
    ['Expense', 'Hangout'],
    ['Expense', 'Room Accessories'],
    ['Expense', 'Medicines'],
    ['Expense', 'Shopping'],
    ['Expense', 'Electricity'],
    ['Expense', 'Room Rent'],
    ['Expense', 'WiFi & Internet'],
    ['Expense', 'Electronics'],
    ['Expense', 'Gas']
  ];
  var startRow = getNextEmptyRowInRange(sheet, 15, 2);
  sheet.getRange(startRow, 15, defaultRows.length, 2).setValues(defaultRows);
}

// ----------------------------------------------------
// ৪. MONTH MAPPING ফাংশনস (R-V কলাম, Cols 18-22)
// ----------------------------------------------------

function saveMonthMappingsToRange(sheet, maps, defaultLabel, replaceAll) {
  if (!Array.isArray(maps)) maps = [];
  
  var existingMap = {};
  var lastRow = sheet.getLastRow();
  if (!replaceAll && lastRow >= 3) {
    var vals = sheet.getRange(3, 18, lastRow - 2, 5).getValues();
    for (var r = 0; r < vals.length; r++) {
      var s = formatDateVal(vals[r][0]);
      var e = formatDateVal(vals[r][1]);
      var l = parseLabelString(vals[r][2]);
      var d = String(vals[r][3] || '').trim().toLowerCase();
      var b = (vals[r][4] !== undefined && vals[r][4] !== '') ? Number(vals[r][4]) : '';
      if (l) {
        existingMap[l.toLowerCase()] = {
          startDate: s,
          endDate: e,
          label: l,
          isDefault: d === 'default' || d === 'true',
          budget: b
        };
      }
    }
  }
  
  for (var k = 0; k < maps.length; k++) {
    var item = maps[k];
    if (item && item.label) {
      var cleanL = parseLabelString(item.label);
      var key = cleanL.toLowerCase();
      var isThisDef = item.isDefault === true || String(item.isDefault).toLowerCase() === 'true' || (defaultLabel && key === defaultLabel);
      var bVal = (item.budget !== undefined && item.budget !== null && item.budget !== '') ? Number(item.budget) : (existingMap[key] ? existingMap[key].budget : '');
      
      existingMap[key] = {
        startDate: formatDateVal(item.startDate) || (existingMap[key] ? existingMap[key].startDate : ''),
        endDate: formatDateVal(item.endDate) || (existingMap[key] ? existingMap[key].endDate : ''),
        label: cleanL,
        isDefault: isThisDef,
        budget: bVal
      };
      if (isThisDef) defaultLabel = key;
    }
  }
  
  var keys = Object.keys(existingMap);
  for (var i = 0; i < keys.length; i++) {
    var obj = existingMap[keys[i]];
    var isDef = (defaultLabel && keys[i] === defaultLabel) || obj.isDefault;
    var rowIdx = i + 3;
    sheet.getRange(rowIdx, 18, 1, 5).setValues([[
      obj.startDate,
      obj.endDate,
      obj.label,
      isDef ? 'default' : '',
      obj.budget !== '' ? obj.budget : ''
    ]]);
  }
  if (replaceAll && lastRow >= 3 + keys.length) {
    sheet.getRange(3 + keys.length, 18, lastRow - (2 + keys.length), 5).clearContent();
  }
}

function setDefaultMonthInRange(sheet, targetDef) {
  var cleanTarget = targetDef.toLowerCase().replace(/[^a-z0-9]/g, '');
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3) {
    var vals = sheet.getRange(3, 18, lastRow - 2, 5).getValues();
    for (var r = 0; r < vals.length; r++) {
      var l = parseLabelString(vals[r][2]).toLowerCase().replace(/[^a-z0-9]/g, '');
      var isMatch = cleanTarget && (l === cleanTarget || (l.length >= 3 && cleanTarget.length >= 3 && (l.indexOf(cleanTarget) !== -1 || cleanTarget.indexOf(l) !== -1)));
      sheet.getRange(r + 3, 21).setValue(isMatch ? 'default' : '');
    }
  }
}

function readMonthMappingsFromRange(sheet, ss) {
  var list = [];
  var lastRow = sheet.getLastRow();
  
  if (lastRow >= 3) {
    var vals = sheet.getRange(3, 18, lastRow - 2, 5).getValues();
    for (var i = 0; i < vals.length; i++) {
      var start = formatDateVal(vals[i][0]);
      var end = formatDateVal(vals[i][1]);
      var label = parseLabelString(vals[i][2]);
      var rawDef = String(vals[i][3] || '').trim().toLowerCase();
      var isDef = rawDef === 'true' || rawDef === 'yes' || rawDef === 'default';
      var budget = (vals[i][4] !== undefined && vals[i][4] !== '') ? (Number(vals[i][4]) || 0) : 0;
      
      if (label && start && end) {
        list.push({
          startDate: start,
          endDate: end,
          label: label,
          isDefault: isDef,
          budget: budget
        });
      }
    }
  }
  return list;
}

// ----------------------------------------------------
// ৫. TASKS ফাংশনস (X-AJ কলাম, Cols 24-36)
// ----------------------------------------------------

function insertTaskToRange(sheet, id, title, dueDate, dueTime, amount, category, priority, notes, status, reminderDays, autoNotify, createdBy, createdAt) {
  var cleanId = String(id).trim();
  var lastRow = sheet.getLastRow();
  var targetRow = 3;

  if (lastRow >= 3) {
    var rows = sheet.getRange(3, 24, lastRow - 2, 13).getValues();
    var firstEmptyRow = -1;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (String(r[0] || '').trim() === cleanId) {
        return;
      }
      if (firstEmptyRow === -1) {
        var isEmpty = true;
        for (var c = 0; c < 13; c++) {
          if (r[c] !== '' && r[c] !== null && r[c] !== undefined) {
            isEmpty = false;
            break;
          }
        }
        if (isEmpty) firstEmptyRow = i + 3;
      }
    }
    targetRow = firstEmptyRow !== -1 ? firstEmptyRow : (rows.length + 3);
  }

  sheet.getRange(targetRow, 24, 1, 13).setValues([[
    String(id),
    String(title),
    formatDateVal(dueDate),
    String(dueTime || '09:00'),
    Number(amount) || 0,
    String(category || 'General'),
    String(priority || 'medium'),
    String(notes || ''),
    String(status || 'pending'),
    Number(reminderDays) || 1,
    String(autoNotify || 'Yes'),
    String(createdBy || sheet.getName()),
    String(createdAt || new Date().toISOString())
  ]]);
}

function handleUpdateTaskRange(sheet, data) {
  var id = String(data.id || '').trim();
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3) {
    var ids = sheet.getRange(3, 24, lastRow - 2, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === id) {
        var r = i + 3;
        sheet.getRange(r, 25, 1, 12).setValues([[
          String(data.title || ''),
          formatDateVal(data.dueDate),
          String(data.dueTime || '09:00'),
          Number(data.amount || 0),
          String(data.category || 'General'),
          String(data.priority || 'medium'),
          String(data.notes || ''),
          String(data.status || 'pending'),
          Number(data.reminderDaysBefore || 1),
          (data.autoNotify === true || String(data.autoNotify).toLowerCase() === 'true') ? 'Yes' : 'No',
          String(data.createdBy || sheet.getName()),
          String(data.createdAt || new Date().toISOString())
        ]]);
        return ContentService.createTextOutput(JSON.stringify({
          result: 'success',
          sheetTab: sheet.getName(),
          message: 'টাস্ক আপডেট সম্পন্ন'
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
  }
  return ContentService.createTextOutput(JSON.stringify({
    result: 'not_found',
    sheetTab: sheet.getName()
  })).setMimeType(ContentService.MimeType.JSON);
}

function handleDeleteTaskRange(sheet, data, params) {
  var idToDelete = String(data.id || (params ? params.id : '') || '').trim();
  var lastRow = sheet.getLastRow();
  
  if (lastRow >= 3) {
    var vals = sheet.getRange(3, 24, lastRow - 2, 13).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      var rowId = String(vals[i][0] || '').trim();
      var isMatch = false;
      
      if (idToDelete && rowId === idToDelete) {
        isMatch = true;
      } else if (!idToDelete && data.title && data.amount) {
        if (String(vals[i][1]).trim() === String(data.title).trim() && Math.abs(Number(vals[i][4])) === Math.abs(Number(data.amount))) {
          isMatch = true;
        }
      }
      
      if (isMatch) {
        var rowNumber = i + 3;
        sheet.getRange(rowNumber, 24, 1, 13).deleteCells(SpreadsheetApp.Dimension.ROWS);
        
        return ContentService.createTextOutput(JSON.stringify({
          result: 'success',
          sheetTab: sheet.getName(),
          message: 'টাস্ক সফলভাবে ডিলিট হয়েছে (X-AJ কলাম রেঞ্জ)',
          row: rowNumber
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
  }
  
  return ContentService.createTextOutput(JSON.stringify({
    result: 'not_found',
    sheetTab: sheet.getName(),
    message: 'টাস্ক খুঁজে পাওয়া যায়নি'
  })).setMimeType(ContentService.MimeType.JSON);
}

function readTasksFromRange(sheet, ss) {
  var list = [];
  var lastRow = sheet.getLastRow();
  
  if (lastRow >= 3) {
    var vals = sheet.getRange(3, 24, lastRow - 2, 13).getValues();
    for (var i = 0; i < vals.length; i++) {
      var id = String(vals[i][0] || '');
      var title = String(vals[i][1] || '').trim();
      if (!title) continue;
      
      var dDate = formatDateVal(vals[i][2]);
      var dTime = String(vals[i][3] || '09:00').trim();
      var amt = Number(vals[i][4]) || 0;
      var cat = String(vals[i][5] || 'General').trim();
      var prio = String(vals[i][6] || 'medium').trim().toLowerCase();
      var nts = String(vals[i][7] || '').trim();
      var stat = String(vals[i][8] || 'pending').trim().toLowerCase();
      var rem = Number(vals[i][9]) || 1;
      var autoN = String(vals[i][10] || '').toLowerCase();
      var isAuto = autoN !== 'no' && autoN !== 'false';
      var cBy = String(vals[i][11] || sheet.getName()).trim();
      var cAt = String(vals[i][12] || '').trim();
      
      list.push({
        id: id || ('task_' + (i + 3)),
        title: title,
        dueDate: dDate,
        dueTime: dTime,
        amount: amt,
        category: cat,
        priority: prio,
        notes: nts,
        status: (stat.indexOf('complete') !== -1 || stat.indexOf('paid') !== -1 || stat.indexOf('done') !== -1) ? 'completed' : 'pending',
        reminderDaysBefore: rem,
        autoNotify: isAuto,
        createdBy: cBy,
        createdAt: cAt
      });
    }
  }
  return list;
}

// ----------------------------------------------------
// ইউটিলিটি ফাংশনস
// ----------------------------------------------------

function parseLabelString(val) {
  if (!val) return '';
  if (val instanceof Date) {
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return months[val.getMonth()] + '-' + val.getFullYear();
  }
  var str = String(val).trim();
  if (str.indexOf('GMT') !== -1 || str.indexOf('Standard Time') !== -1) {
    var d = new Date(str);
    if (!isNaN(d.getTime())) {
      var ms = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      return ms[d.getMonth()] + '-' + d.getFullYear();
    }
  }
  return str;
}

function formatDateVal(val) {
  if (!val) return '';
  var getTz = function() {
    try {
      return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Dhaka';
    } catch (e) {
      return 'Asia/Dhaka';
    }
  };
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '';
    try {
      return Utilities.formatDate(val, getTz(), 'yyyy-MM-dd');
    } catch (e) {
      var y = val.getFullYear();
      var m = String(val.getMonth() + 1).padStart(2, '0');
      var d = String(val.getDate()).padStart(2, '0');
      return y + '-' + m + '-' + d;
    }
  }
  var str = String(val).trim();
  var isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[\sT])/);
  if (isoMatch) {
    return isoMatch[1] + '-' + String(Number(isoMatch[2])).padStart(2, '0') + '-' + String(Number(isoMatch[3])).padStart(2, '0');
  }
  if (str.indexOf('GMT') !== -1 || str.indexOf('Standard Time') !== -1) {
    var dateObj = new Date(str);
    if (!isNaN(dateObj.getTime())) {
      try {
        return Utilities.formatDate(dateObj, getTz(), 'yyyy-MM-dd');
      } catch (e) {
        var y2 = dateObj.getFullYear();
        var m2 = String(dateObj.getMonth() + 1).padStart(2, '0');
        var d2 = String(dateObj.getDate()).padStart(2, '0');
        return y2 + '-' + m2 + '-' + d2;
      }
    }
  }
  return str;
}

// ইউজার ডিটেইলস সংরক্ষণ বা আপডেট (AL:AQ কলাম রেঞ্জ + AR কলাম স্ট্যাটাস/মেটাডাটা)
function saveUserToRange(ss, data) {
  var mainSheet = ss.getSheetByName('abujar287');
  if (!mainSheet) {
    mainSheet = ss.getSheets()[0];
    if (mainSheet) {
      try { mainSheet.setName('abujar287'); } catch (err) {}
    } else {
      mainSheet = ss.insertSheet('abujar287');
    }
  }
  ensureUnifiedTemplateHeaders(mainSheet);

  var fullName = String(data.fullName || data.displayName || '').trim();
  var username = String(data.username || '').trim().toLowerCase();
  var password = String(data.password || '').trim();
  var userSheetTab = String(data.userSheetTab || data.sheetTab || username).trim();
  var role = String(data.role || 'member').trim();
  var accessTab = String(
    data.accessTab ||
    'summary, entry, details, bajar_list, pocket_audit, budget, upcoming_cost, upcoming_3_month, money_plant_365, monthly_summary, monthly_statement, lifetime_details, settings, theme'
  ).trim();

  if (!username) return;

  var lastRow = mainSheet.getLastRow();
  var foundRow = -1;

  if (lastRow >= 3) {
    var userVals = mainSheet.getRange(3, 39, lastRow - 2, 1).getValues(); // Column AM (39) is username
    for (var i = 0; i < userVals.length; i++) {
      if (String(userVals[i][0] || '').trim().toLowerCase() === username) {
        foundRow = i + 3;
        break;
      }
    }
  }

  if (foundRow > 0 && !password) {
    password = String(mainSheet.getRange(foundRow, 40).getValue() || '').trim();
  }

  var metaObj = {};
  if (data.isActive === false || String(data.isActive).toLowerCase() === 'false') {
    metaObj.isActive = false;
  }
  if (data.isReadOnly === true || String(data.isReadOnly).toLowerCase() === 'true') {
    metaObj.isReadOnly = true;
  }
  if (data.viewTargetTab) {
    metaObj.viewTargetTab = String(data.viewTargetTab).trim();
  }
  if (data.createdAt) {
    metaObj.createdAt = String(data.createdAt).trim();
  }
  if (data.assignedTheme) {
    metaObj.assignedTheme = String(data.assignedTheme).trim();
  }
  if (data.tabSchemaVersion !== undefined && data.tabSchemaVersion !== null && data.tabSchemaVersion !== '') {
    var verNum = Number(data.tabSchemaVersion);
    if (verNum > 0) metaObj.tabSchemaVersion = verNum;
  }
  var metaStr = Object.keys(metaObj).length > 0 ? JSON.stringify(metaObj) : '';

  if (foundRow > 0) {
    mainSheet.getRange(foundRow, 38, 1, 6).setValues([[fullName, username, password, userSheetTab, role, accessTab]]);
    mainSheet.getRange(foundRow, 44).setValue(metaStr);
  } else {
    var targetRow = getNextEmptyRowInRange(mainSheet, 38, 6);
    mainSheet.getRange(targetRow, 38, 1, 6).setValues([[fullName, username, password, userSheetTab, role, accessTab]]);
    if (metaStr) {
      mainSheet.getRange(targetRow, 44).setValue(metaStr);
    }
    try {
      mainSheet.getRange(targetRow, 38, 1, 6).setBorder(true, true, true, true, true, true);
    } catch (e) {}
  }
}

// ইউজার ডিলিট করা (শুধুমাত্র abujar287 এর AL:AR কলাম রেঞ্জ ডিলিট ও শিফট আপ)
function handleDeleteUserFromRange(ss, data, params) {
  var rawUsername = (data && data.username) ? data.username : (params && params.username ? params.username : '');
  var targetUsername = String(rawUsername || '').trim().toLowerCase();

  if (!targetUsername) {
    return ContentService.createTextOutput(JSON.stringify({
      result: 'error',
      message: 'ইউজারনেম পাওয়া যায়নি'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  if (targetUsername === 'abujar287') {
    return ContentService.createTextOutput(JSON.stringify({
      result: 'forbidden',
      message: 'মেইন সুপার অ্যাডমিন ইউজার ডিলিট করা যাবে না'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var mainSheet = ss.getSheetByName('abujar287') || getTargetSheet(ss, 'abujar287', true);
  if (!mainSheet) {
    return ContentService.createTextOutput(JSON.stringify({
      result: 'not_found',
      message: 'মেইন শিট পাওয়া যায়নি'
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var lastRow = mainSheet.getLastRow();
  if (lastRow >= 3) {
    var vals = mainSheet.getRange(3, 38, lastRow - 2, 6).getValues(); // AL:AQ
    for (var i = vals.length - 1; i >= 0; i--) {
      var colAL = String(vals[i][0] || '').trim().toLowerCase();
      var colAM = String(vals[i][1] || '').trim().toLowerCase();
      if ((colAM && colAM === targetUsername) || (!colAM && colAL && colAL === targetUsername)) {
        var rowNumber = i + 3;
        mainSheet.getRange(rowNumber, 38, 1, 7).deleteCells(SpreadsheetApp.Dimension.ROWS);
        return ContentService.createTextOutput(JSON.stringify({
          result: 'success',
          username: targetUsername,
          row: rowNumber,
          message: 'ইউজার AL:AQ কলাম থেকে সফলভাবে ডিলিট হয়েছে'
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
  }

  return ContentService.createTextOutput(JSON.stringify({
    result: 'not_found',
    username: targetUsername,
    message: 'শিটে ইউজারটি খুঁজে পাওয়া যায়নি'
  })).setMimeType(ContentService.MimeType.JSON);
}

function readUsersFromRange(ss, includeCounts) {
  var mainSheet = getTargetSheet(ss, 'abujar287', true);
  if (!mainSheet) return [];

  var shouldCount = includeCounts !== false;
  var sheetMap = {};
  if (shouldCount) {
    var allSheets = ss.getSheets();
    for (var s = 0; s < allSheets.length; s++) {
      sheetMap[allSheets[s].getName().trim().toLowerCase()] = allSheets[s];
    }
  }
  
  var lastRow = mainSheet.getLastRow();
  var users = [];
  if (lastRow >= 3) {
    // Read columns AL (38) to AR (44)
    var numColsToRead = mainSheet.getMaxColumns() >= 44 ? 7 : 6;
    var vals = mainSheet.getRange(3, 38, lastRow - 2, numColsToRead).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i];
      var colAL = String(r[0] || '').trim();
      var colAM = String(r[1] || '').trim();
      var colAN = String(r[2] || '').trim();
      var colAO = String(r[3] || '').trim();
      var colAP = String(r[4] || '').trim();
      var colAQ = String(r[5] || '').trim();
      var colAR = numColsToRead >= 7 ? String(r[6] || '').trim() : '';
      
      // If row has any data in AL:AQ
      if (colAL || colAM || colAN || colAO) {
        var username = colAM || colAL;
        // Skip header if repeated
        if (username.toLowerCase() === 'username' || username.toLowerCase() === 'full name') {
          continue;
        }
        var displayName = colAL || colAM || username;
        var password = colAN;
        var sheetTab = colAO || username;
        var role = colAP || 'member';
        var rawAllowed =
          colAQ ||
          'summary,entry,details,bajar_list,pocket_audit,budget,upcoming_cost,upcoming_3_month,money_plant_365,monthly_summary,monthly_statement,lifetime_details,settings,theme';
        var allowedTabs = rawAllowed.split(',').map(function(s){return s.trim().toLowerCase();}).filter(function(s){return s !== '';});

        var isActive = true;
        var isReadOnly = false;
        var viewTargetTab = '';
        var createdAt = '';
        var assignedTheme = '';
        var tabSchemaVersion = 0;

        if (colAR) {
          if (colAR.charAt(0) === '{') {
            try {
              var parsedMeta = JSON.parse(colAR);
              if (parsedMeta && typeof parsedMeta === 'object') {
                if (parsedMeta.isActive === false) isActive = false;
                if (parsedMeta.isReadOnly === true) isReadOnly = true;
                if (parsedMeta.viewTargetTab) viewTargetTab = String(parsedMeta.viewTargetTab).trim();
                if (parsedMeta.createdAt) createdAt = String(parsedMeta.createdAt).trim();
                if (parsedMeta.assignedTheme) assignedTheme = String(parsedMeta.assignedTheme).trim();
                if (parsedMeta.tabSchemaVersion) tabSchemaVersion = Number(parsedMeta.tabSchemaVersion) || 0;
              }
            } catch (e) {}
          } else if (colAR.toLowerCase() === 'inactive' || colAR.toLowerCase() === 'false') {
            isActive = false;
          }
        }

        // Backward-compatible default: backfill upcoming_3_month for pre-v3 users when reading from sheet
        var isSuperRow = username.toLowerCase() === 'abujar287' || role.toLowerCase() === 'super_admin';
        if (!isSuperRow && tabSchemaVersion < 3 && allowedTabs.indexOf('upcoming_3_month') === -1) {
          allowedTabs.push('upcoming_3_month');
        }

        var userObj = {
          displayName: displayName,
          username: username,
          password: password,
          sheetTab: sheetTab,
          role: role,
          allowedTabs: allowedTabs,
          isActive: isActive,
          isReadOnly: isReadOnly,
          viewTargetTab: viewTargetTab,
          createdAt: createdAt,
          assignedTheme: assignedTheme,
          tabSchemaVersion: tabSchemaVersion
        };

        if (shouldCount) {
          var recordCount = 0;
          var userSheet = sheetMap[sheetTab.trim().toLowerCase()] || null;
          if (userSheet) {
            var uLastRow = userSheet.getLastRow();
            if (uLastRow >= 3) {
              var entryRows = userSheet.getRange(3, 1, uLastRow - 2, 7).getValues();
              for (var eIdx = 0; eIdx < entryRows.length; eIdx++) {
                var er = entryRows[eIdx];
                if (er[0] || er[1] || er[2] || er[3] || er[4] || er[5]) {
                  recordCount++;
                }
              }
            }
          }
          userObj.recordCount = recordCount;
        }
        
        users.push(userObj);
      }
    }
  }
  return users;
}

// ----------------------------------------------------
// ৬. UPCOMING 3 MONTH ফাংশনস (AS2:AV কলাম, Cols 45-48)
// ----------------------------------------------------

function formatBouMonthLabel(val) {
  if (!val) return '';
  if (val instanceof Date) {
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var d = String(val.getDate()).padStart(2, '0');
    var m = months[val.getMonth()] || '';
    var y = String(val.getFullYear()).slice(-2);
    return d + '-' + m + '-' + y;
  }
  var str = String(val).trim();
  if (str.indexOf('GMT') !== -1 || str.indexOf('Standard Time') !== -1) {
    var dt = new Date(str);
    if (!isNaN(dt.getTime())) {
      var ms = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      return String(dt.getDate()).padStart(2, '0') + '-' + (ms[dt.getMonth()] || '') + '-' + String(dt.getFullYear()).slice(-2);
    }
  }
  return str;
}

var NON_ADMIN_FORECAST_CATEGORIES_ = [
  'Room Rent',
  'Gas',
  'Wi-Fi',
  'Electricity',
  'Bazar',
  'Hand Cost',
  'Savings',
  'Shopping',
  'Family Cost'
];

var NON_ADMIN_FORECAST_ALIASES_ = {
  'room rent': 'Room Rent',
  'gas': 'Gas',
  'wi-fi': 'Wi-Fi',
  'wifi': 'Wi-Fi',
  'wifi & internet': 'Wi-Fi',
  'wi-fi & internet': 'Wi-Fi',
  'electricity': 'Electricity',
  'bazar': 'Bazar',
  'বাজার': 'Bazar',
  'bazar (বাজার)': 'Bazar',
  'hand cost': 'Hand Cost',
  'savings': 'Savings',
  'saving': 'Savings',
  'shopping': 'Shopping',
  'family cost': 'Family Cost'
};

function isSimplifiedUpcoming3MonthContext_(ss, sheet, dataOrParams) {
  var opts = dataOrParams || {};
  if (opts.isSimplified === true || String(opts.isSimplified || '').toLowerCase() === 'true') {
    return true;
  }
  var reqRole = String(opts.role || '').trim().toLowerCase();
  if (reqRole && reqRole !== 'super_admin') {
    return true;
  }
  var sheetName = sheet ? String(sheet.getName() || '').trim().toLowerCase() : '';
  if (sheetName && sheetName !== 'abujar287') {
    return true;
  }
  if (opts.isSimplified === false || String(opts.isSimplified || '').toLowerCase() === 'false') {
    if (sheetName === 'abujar287') return false;
  }
  return false;
}

function sanitizeNonAdminUpcoming3MonthData_(raw) {
  var src = raw || {};
  var mLabels = Array.isArray(src.monthLabels) ? src.monthLabels : ['', '', ''];
  var toTuple = function(arr) {
    return [
      Number(arr && arr[0]) || 0,
      Number(arr && arr[1]) || 0,
      Number(arr && arr[2]) || 0
    ];
  };
  var srcVals = (src.categoryValues && typeof src.categoryValues === 'object') ? src.categoryValues : {};
  var lowerMap = {};
  var keys = Object.keys(srcVals);
  for (var i = 0; i < keys.length; i++) {
    var rawKey = String(keys[i] || '').trim().toLowerCase();
    var canonical = NON_ADMIN_FORECAST_ALIASES_[rawKey];
    if (canonical && !lowerMap[canonical]) {
      lowerMap[canonical] = toTuple(srcVals[keys[i]]);
    }
  }

  var catValues = {};
  for (var c = 0; c < NON_ADMIN_FORECAST_CATEGORIES_.length; c++) {
    var catName = NON_ADMIN_FORECAST_CATEGORIES_[c];
    catValues[catName] = lowerMap[catName] ? lowerMap[catName] : [0, 0, 0];
  }

  return {
    monthLabels: [
      mLabels[0] ? String(mLabels[0]).trim() : '',
      mLabels[1] ? String(mLabels[1]).trim() : '',
      mLabels[2] ? String(mLabels[2]).trim() : ''
    ],
    categories: NON_ADMIN_FORECAST_CATEGORIES_.slice(),
    categoryValues: catValues,
    salary: toTuple(src.salary),
    have: toTuple(src.have),
    loan: toTuple(src.loan),
    bkashLoanTotal: 0,
    forceRebuild: src.forceRebuild === true || String(src.forceRebuild || '').toLowerCase() === 'true',
    isSimplified: true
  };
}

function seedDefaultUpcoming3MonthForNewTab_(sheet, ss) {
  if (!sheet) return;
  if (sheet.getName().trim().toLowerCase() === 'abujar287') return;
  var existing = readUpcoming3MonthFromRange(sheet, ss, { isSimplified: true });
  if (existing) return;
  saveUpcoming3MonthToRange(sheet, sanitizeNonAdminUpcoming3MonthData_({ forceRebuild: true }), ss);
}

function syncNonAdminForecastTabs(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var mainSheet = getTargetSheet(ss, 'abujar287', true);
  if (!mainSheet) return 0;

  var lastRow = mainSheet.getLastRow();
  if (lastRow < 3) return 0;

  var numColsToRead = mainSheet.getMaxColumns() >= 44 ? 7 : 6;
  if (mainSheet.getMaxColumns() < 44) {
    mainSheet.insertColumnsAfter(mainSheet.getMaxColumns(), 44 - mainSheet.getMaxColumns());
    numColsToRead = 7;
  }

  var vals = mainSheet.getRange(3, 38, lastRow - 2, numColsToRead).getValues();
  var updatedCount = 0;

  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var username = String(r[1] || r[0] || '').trim().toLowerCase();
    if (!username || username === 'username' || username === 'full name' || username === 'abujar287') {
      continue;
    }
    var sheetTabName = String(r[3] || username).trim();
    var role = String(r[4] || 'member').trim().toLowerCase();
    if (role === 'super_admin') continue;

    var rawAllowed = String(r[5] || '').trim();
    var tabsArr = rawAllowed
      ? rawAllowed.split(',').map(function(s) { return s.trim().toLowerCase(); }).filter(function(s) { return s !== ''; })
      : ['summary', 'entry', 'details', 'bajar_list', 'pocket_audit', 'budget', 'upcoming_cost', 'upcoming_3_month', 'money_plant_365', 'monthly_summary', 'monthly_statement', 'lifetime_details', 'settings', 'theme'];

    var colAR = String(r[6] || '').trim();
    var metaObj = {};
    if (colAR && colAR.charAt(0) === '{') {
      try {
        var parsed = JSON.parse(colAR);
        if (parsed && typeof parsed === 'object') metaObj = parsed;
      } catch (e) {}
    } else if (colAR.toLowerCase() === 'inactive' || colAR.toLowerCase() === 'false') {
      metaObj.isActive = false;
    }

    var currentVer = Number(metaObj.tabSchemaVersion) || 0;
    var rowModified = false;

    if (currentVer < 3) {
      if (tabsArr.indexOf('upcoming_3_month') === -1) {
        tabsArr.push('upcoming_3_month');
      }
      metaObj.tabSchemaVersion = 3;
      rowModified = true;
    }

    if (rowModified) {
      var targetRow = i + 3;
      mainSheet.getRange(targetRow, 43).setValue(tabsArr.join(', '));
      mainSheet.getRange(targetRow, 44).setValue(JSON.stringify(metaObj));
      updatedCount++;
    }

    if (role !== 'super_admin_2' && sheetTabName && sheetTabName.toLowerCase() !== 'abujar287') {
      var uSheet = ss.getSheetByName(sheetTabName);
      if (uSheet) {
        ensureUnifiedTemplateHeaders(uSheet);
        seedDefaultUpcoming3MonthForNewTab_(uSheet, ss);
      }
    }
  }

  return updatedCount;
}

function saveUpcoming3MonthToRange(sheet, data, ss) {
  if (sheet.getMaxColumns() < 48) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 48 - sheet.getMaxColumns());
  }
  ensureUnifiedTemplateHeaders(sheet);

  var isSimplified = isSimplifiedUpcoming3MonthContext_(ss, sheet, data);
  var effectiveData = isSimplified ? sanitizeNonAdminUpcoming3MonthData_(data) : (data || {});

  var mLabels = Array.isArray(effectiveData.monthLabels) ? effectiveData.monthLabels : ['', '', ''];
  var m1 = mLabels[0] ? String(mLabels[0]).trim() : '';
  var m2 = mLabels[1] ? String(mLabels[1]).trim() : '';
  var m3 = mLabels[2] ? String(mLabels[2]).trim() : '';

  var cats = Array.isArray(effectiveData.categories) ? effectiveData.categories : [];
  var catValues = (effectiveData.categoryValues && typeof effectiveData.categoryValues === 'object') ? effectiveData.categoryValues : {};
  var sal = Array.isArray(effectiveData.salary) ? effectiveData.salary : [0, 0, 0];
  var have = Array.isArray(effectiveData.have) ? effectiveData.have : [0, 0, 0];
  var loan = Array.isArray(effectiveData.loan) ? effectiveData.loan : [0, 0, 0];
  var bkashTotal = isSimplified ? 0 : (Number(effectiveData.bkashLoanTotal) || 0);

  var targetCats = [];
  for (var i = 0; i < cats.length; i++) {
    var cName = String(cats[i] || '').trim();
    if (!cName) continue;
    var vals = Array.isArray(catValues[cName]) ? catValues[cName] : [0, 0, 0];
    targetCats.push({
      name: cName,
      v1: Number(vals[0]) || 0,
      v2: Number(vals[1]) || 0,
      v3: Number(vals[2]) || 0
    });
  }
  if (targetCats.length === 0) {
    targetCats.push({ name: 'Room Rent', v1: 0, v2: 0, v3: 0 });
  }

  // Check if existing AS3:AV structure matches target categories & key rows
  // If structure matches, update ONLY changed data cells in-place!
  var forceRebuild = effectiveData.forceRebuild === true || String(effectiveData.forceRebuild).toLowerCase() === 'true';
  var lastRow = sheet.getLastRow();
  var canUpdateInPlace = !forceRebuild && lastRow >= 3;
  var existingCats = [];
  var rowMap = {};

  if (canUpdateInPlace) {
    var existingRangeVals = sheet.getRange(3, 45, lastRow - 2, 4).getValues();
    var inCatSection = true;
    for (var r = 0; r < existingRangeVals.length; r++) {
      var lbl = String(existingRangeVals[r][0] || '').trim();
      var rNum = r + 3;
      if (!lbl) continue;
      var low = lbl.toLowerCase();

      if (low === 'bou gift') {
        canUpdateInPlace = false;
        break;
      } else if (low === 'salary') {
        inCatSection = false;
        rowMap.salary = { row: rNum, vals: existingRangeVals[r] };
      } else if (low === 'have') {
        inCatSection = false;
        rowMap.have = { row: rNum, vals: existingRangeVals[r] };
      } else if (low === 'loan') {
        inCatSection = false;
        rowMap.loan = { row: rNum, vals: existingRangeVals[r] };
      } else if (low === 'bkash loan total') {
        inCatSection = false;
        rowMap.bkashTotal = { row: rNum, vals: existingRangeVals[r] };
        if (isSimplified) {
          canUpdateInPlace = false;
          break;
        }
      } else if (low === 'total' || low === 'arrear' || low === 'arrears' || low === 'bkash loan payment' || low === 'final due') {
        inCatSection = false;
        if (isSimplified && (low === 'bkash loan payment' || low === 'final due')) {
          canUpdateInPlace = false;
          break;
        }
      } else if (inCatSection) {
        existingCats.push({ name: lbl, nameLower: low, row: rNum, vals: existingRangeVals[r] });
      }
    }

    if (
      canUpdateInPlace &&
      (existingCats.length !== targetCats.length ||
      !rowMap.salary || !rowMap.have || !rowMap.loan || (!isSimplified && !rowMap.bkashTotal))
    ) {
      canUpdateInPlace = false;
    } else if (canUpdateInPlace) {
      for (var c = 0; c < targetCats.length; c++) {
        if (existingCats[c].nameLower !== targetCats[c].name.toLowerCase()) {
          canUpdateInPlace = false;
          break;
        }
      }
    }
  }

  if (canUpdateInPlace) {
    var curHeaders = sheet.getRange(2, 45, 1, 4).getValues()[0];
    if (
      String(curHeaders[0] || '').trim() !== 'Category' ||
      parseLabelString(curHeaders[1]) !== m1 ||
      parseLabelString(curHeaders[2]) !== m2 ||
      parseLabelString(curHeaders[3]) !== m3
    ) {
      sheet.getRange(2, 45, 1, 4)
        .setValues([['Category', m1, m2, m3]])
        .setFontWeight('bold')
        .setHorizontalAlignment('center');
    }

    for (var idx = 0; idx < targetCats.length; idx++) {
      var tc = targetCats[idx];
      var ec = existingCats[idx];
      if (
        (Number(ec.vals[1]) || 0) !== tc.v1 ||
        (Number(ec.vals[2]) || 0) !== tc.v2 ||
        (Number(ec.vals[3]) || 0) !== tc.v3
      ) {
        sheet.getRange(ec.row, 46, 1, 3).setValues([[tc.v1, tc.v2, tc.v3]]);
      }
    }

    var sal1 = Number(sal[0]) || 0, sal2 = Number(sal[1]) || 0, sal3 = Number(sal[2]) || 0;
    if ((Number(rowMap.salary.vals[1]) || 0) !== sal1 || (Number(rowMap.salary.vals[2]) || 0) !== sal2 || (Number(rowMap.salary.vals[3]) || 0) !== sal3) {
      sheet.getRange(rowMap.salary.row, 46, 1, 3).setValues([[sal1, sal2, sal3]]);
    }

    var h1 = Number(have[0]) || 0, h2 = Number(have[1]) || 0, h3 = Number(have[2]) || 0;
    if ((Number(rowMap.have.vals[1]) || 0) !== h1 || (Number(rowMap.have.vals[2]) || 0) !== h2 || (Number(rowMap.have.vals[3]) || 0) !== h3) {
      sheet.getRange(rowMap.have.row, 46, 1, 3).setValues([[h1, h2, h3]]);
    }

    var l1 = Number(loan[0]) || 0, l2 = Number(loan[1]) || 0, l3 = Number(loan[2]) || 0;
    if ((Number(rowMap.loan.vals[1]) || 0) !== l1 || (Number(rowMap.loan.vals[2]) || 0) !== l2 || (Number(rowMap.loan.vals[3]) || 0) !== l3) {
      sheet.getRange(rowMap.loan.row, 46, 1, 3).setValues([[l1, l2, l3]]);
    }

    if (!isSimplified && rowMap.bkashTotal && (Number(rowMap.bkashTotal.vals[1]) || 0) !== bkashTotal) {
      sheet.getRange(rowMap.bkashTotal.row, 46).setValue(bkashTotal);
    }
    return;
  }

  // Full rebuild ONLY inside AS3:AV (only when AS3:AV empty OR categories added/removed)
  if (lastRow >= 3) {
    sheet.getRange(3, 45, lastRow - 2, 4).breakApart().clearContent().setBorder(false, false, false, false, false, false);
  }

  sheet.getRange(2, 45, 1, 4)
    .setValues([['Category', m1, m2, m3]])
    .setFontWeight('bold')
    .setHorizontalAlignment('center');

  var allRows = [];
  var catStartRow = 3;
  for (var k = 0; k < targetCats.length; k++) {
    allRows.push([targetCats[k].name, targetCats[k].v1, targetCats[k].v2, targetCats[k].v3]);
  }
  var catEndRow = catStartRow + allRows.length - 1;

  allRows.push(['', '', '', '']);
  var rSal = catStartRow + allRows.length;
  allRows.push(['Salary', Number(sal[0]) || 0, Number(sal[1]) || 0, Number(sal[2]) || 0]);
  var rHave = catStartRow + allRows.length;
  allRows.push(['Have', Number(have[0]) || 0, Number(have[1]) || 0, Number(have[2]) || 0]);
  var rLoan = catStartRow + allRows.length;
  allRows.push(['Loan', Number(loan[0]) || 0, Number(loan[1]) || 0, Number(loan[2]) || 0]);

  var rTotal = catStartRow + allRows.length;
  allRows.push([
    'Total',
    '=SUM(AT' + rSal + ':AT' + rLoan + ')',
    '=SUM(AU' + rSal + ':AU' + rLoan + ')',
    '=SUM(AV' + rSal + ':AV' + rLoan + ')'
  ]);

  var rArrear = catStartRow + allRows.length;
  allRows.push([
    'Arrear',
    '=AT' + rTotal + '-SUM(AT' + catStartRow + ':AT' + catEndRow + ')',
    '=AU' + rTotal + '-SUM(AU' + catStartRow + ':AU' + catEndRow + ')',
    '=AV' + rTotal + '-SUM(AV' + catStartRow + ':AV' + catEndRow + ')'
  ]);

  var rBkashTot = 0;
  var rFinalDue = 0;
  if (!isSimplified) {
    allRows.push(['', '', '', '']);
    rBkashTot = catStartRow + allRows.length;
    allRows.push(['Bkash Loan Total', bkashTotal, '', '']);

    var rBkashPay = catStartRow + allRows.length;
    allRows.push([
      'Bkash Loan Payment',
      '=SUMIF($AS$' + catStartRow + ':$AS$' + catEndRow + ',"*Bkash*",AT' + catStartRow + ':AT' + catEndRow + ')',
      '=SUMIF($AS$' + catStartRow + ':$AS$' + catEndRow + ',"*Bkash*",AU' + catStartRow + ':AU' + catEndRow + ')',
      '=SUMIF($AS$' + catStartRow + ':$AS$' + catEndRow + ',"*Bkash*",AV' + catStartRow + ':AV' + catEndRow + ')'
    ]);

    rFinalDue = catStartRow + allRows.length;
    allRows.push([
      'Final Due',
      '=AT' + rBkashTot + '-AT' + rBkashPay,
      '=AT' + rFinalDue + '-AU' + rBkashPay,
      '=AU' + rFinalDue + '-AV' + rBkashPay
    ]);
  }

  var totalWritten = allRows.length;
  sheet.getRange(3, 45, totalWritten, 4).setValues(allRows);

  try {
    sheet.getRange(catStartRow, 45, catEndRow - catStartRow + 1, 4).setBorder(true, true, true, true, true, true).setFontWeight('normal');
    sheet.getRange(catEndRow + 1, 45, 1, 4).setBorder(false, false, false, false, false, false);
    sheet.getRange(rSal, 45, 5, 4).setBorder(true, true, true, true, true, true).setFontWeight('normal');
    sheet.getRange(rTotal, 45, 2, 4).setFontWeight('bold');
    if (!isSimplified && rBkashTot > 0 && rFinalDue > 0) {
      sheet.getRange(rArrear + 1, 45, 1, 4).setBorder(false, false, false, false, false, false);
      sheet.getRange(rBkashTot, 45, 3, 4).setBorder(true, true, true, true, true, true).setFontWeight('normal');
      sheet.getRange(rFinalDue, 45, 1, 4).setFontWeight('bold');
    }
    sheet.getRange(3, 46, totalWritten, 3).setNumberFormat('#,##0');
  } catch (e) {}
}

function readUpcoming3MonthFromRange(sheet, ss, dataOrParams) {
  if (sheet.getMaxColumns() < 48) return null;
  var lastRow = sheet.getLastRow();
  if (lastRow < 3) return null;

  var isSimplified = isSimplifiedUpcoming3MonthContext_(ss, sheet, dataOrParams);
  var vals = sheet.getRange(2, 45, lastRow - 1, 4).getValues();
  if (!vals || vals.length < 2) return null;

  var monthLabels = [
    parseLabelString(vals[0][1]),
    parseLabelString(vals[0][2]),
    parseLabelString(vals[0][3])
  ];

  var categories = [];
  var categoryValues = {};
  var salary = [0, 0, 0];
  var have = [0, 0, 0];
  var loan = [0, 0, 0];
  var bkashLoanTotal = 0;
  var inCategories = true;
  var hasFunding = false;

  for (var i = 1; i < vals.length; i++) {
    var row = vals[i];
    var label = String(row[0] || '').trim();
    if (!label) continue;

    var lower = label.toLowerCase();
    var v1 = Number(row[1]) || 0;
    var v2 = Number(row[2]) || 0;
    var v3 = Number(row[3]) || 0;

    if (lower === 'bou gift') {
      break;
    } else if (lower === 'salary') {
      inCategories = false;
      salary = [v1, v2, v3];
      if (v1 || v2 || v3) hasFunding = true;
    } else if (lower === 'have') {
      inCategories = false;
      have = [v1, v2, v3];
      if (v1 || v2 || v3) hasFunding = true;
    } else if (lower === 'loan') {
      inCategories = false;
      loan = [v1, v2, v3];
      if (v1 || v2 || v3) hasFunding = true;
    } else if (lower === 'total' || lower === 'arrear' || lower === 'arrears' || lower === 'bkash loan payment' || lower === 'final due') {
      inCategories = false;
    } else if (lower === 'bkash loan total') {
      inCategories = false;
      bkashLoanTotal = v1;
    } else if (inCategories) {
      categories.push(label);
      categoryValues[label] = [v1, v2, v3];
    }
  }

  if (categories.length === 0 && !hasFunding && bkashLoanTotal === 0) {
    return null;
  }

  var parsedPlan = {
    monthLabels: monthLabels,
    categories: categories,
    categoryValues: categoryValues,
    salary: salary,
    have: have,
    loan: loan,
    bkashLoanTotal: bkashLoanTotal
  };

  if (isSimplified) {
    return sanitizeNonAdminUpcoming3MonthData_(parsedPlan);
  }

  return parsedPlan;
}

// ----------------------------------------------------
// ৭. BOU GIFT ফাংশনস (AX:AZ কলাম, Cols 50-52)
//    - পুরোনো ডাটা কখনো মুছবে না
//    - নতুন মাস আসলে নিচে Append হবে
//    - কোনো মাসের Give পরিবর্তন হলে শুধু ঐ সেল আপডেট হবে
// ----------------------------------------------------

function normalizeBouMonthKeySheet(val) {
  var str = formatBouMonthLabel(val);
  if (!str) return '';
  var lower = str.toLowerCase();
  var months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  var mIdx = -1;
  for (var i = 0; i < months.length; i++) {
    if (lower.indexOf(months[i]) !== -1) {
      mIdx = i + 1;
      break;
    }
  }
  if (mIdx === -1) return lower;
  var yr4 = lower.match(/(20\d{2})/);
  var yr2 = lower.match(/(?:-|\/|\s)(\d{2})$/);
  var year = yr4 ? Number(yr4[1]) : (yr2 ? (2000 + Number(yr2[1])) : new Date().getFullYear());
  return year + '-' + String(mIdx).padStart(2, '0');
}

function saveBouGiftToRange(sheet, bouGiftArray) {
  ensureBouGiftHeaders(sheet);
  if (!Array.isArray(bouGiftArray) || bouGiftArray.length === 0) return;

  var lastRow = sheet.getLastRow();
  var existingByKey = {};
  var lastBouDataRow = 6;

  if (lastRow >= 7) {
    var existingVals = sheet.getRange(7, 50, lastRow - 6, 3).getValues();
    for (var i = 0; i < existingVals.length; i++) {
      var rawMonth = existingVals[i][0];
      if (!rawMonth) continue;
      var formattedLabel = formatBouMonthLabel(rawMonth);
      var key = normalizeBouMonthKeySheet(formattedLabel);
      var rowNum = i + 7;
      if (rowNum > lastBouDataRow) lastBouDataRow = rowNum;
      if (key) {
        existingByKey[key] = {
          row: rowNum,
          month: formattedLabel,
          budget: Number(existingVals[i][1]) || 0,
          give: Number(existingVals[i][2]) || 0
        };
      }
    }
  }

  var nextAppendRow = lastBouDataRow + 1;

  for (var j = 0; j < bouGiftArray.length; j++) {
    var item = bouGiftArray[j];
    if (!item || !item.month) continue;
    var mLabel = String(item.month).trim();
    var mKey = normalizeBouMonthKeySheet(mLabel);
    var budgetVal = Number(item.budget) || 0;
    var giveVal = Number(item.give) || 0;

    if (mKey && existingByKey[mKey]) {
      var ex = existingByKey[mKey];
      // Update ONLY the changed cell(s), leaving all existing rows untouched
      if (ex.budget !== budgetVal) {
        sheet.getRange(ex.row, 51).setValue(budgetVal);
      }
      if (ex.give !== giveVal) {
        sheet.getRange(ex.row, 52).setValue(giveVal);
      }
    } else {
      // Append new month strictly at the bottom below existing rows
      sheet.getRange(nextAppendRow, 50, 1, 3).setValues([[mLabel, budgetVal, giveVal]]);
      try {
        sheet.getRange(nextAppendRow, 50).setNumberFormat('@');
        sheet.getRange(nextAppendRow, 51, 1, 2).setNumberFormat('#,##0');
        sheet.getRange(nextAppendRow, 50, 1, 3).setBorder(true, true, true, true, true, true).setFontWeight('normal');
      } catch (e) {}
      if (mKey) {
        existingByKey[mKey] = { row: nextAppendRow, month: mLabel, budget: budgetVal, give: giveVal };
      }
      nextAppendRow++;
    }
  }
}

function readBouGiftFromRange(sheet) {
  if (sheet.getMaxColumns() < 52) return [];
  var lastRow = sheet.getLastRow();
  if (lastRow < 7) return [];

  var vals = sheet.getRange(7, 50, lastRow - 6, 3).getValues();
  var list = [];
  for (var i = 0; i < vals.length; i++) {
    var mRaw = vals[i][0];
    if (!mRaw) continue;
    var mLabel = formatBouMonthLabel(mRaw);
    if (!mLabel) continue;
    list.push({
      month: mLabel,
      budget: Number(vals[i][1]) || 0,
      give: Number(vals[i][2]) || 0
    });
  }
  return list;
}

// ----------------------------------------------------
// ৮. POCKET AUDIT ফাংশনস (BB:BG কলাম, Cols 54-59)
// ----------------------------------------------------

function savePocketAuditToRange(sheet, monthLabel, metrics) {
  ensurePocketAuditHeaders(sheet);
  var cleanMonth = parseLabelString(monthLabel) || String(monthLabel || '_default').trim() || '_default';
  var cleanKey = cleanMonth.toLowerCase();

  var mObj = metrics || {};
  var bankVal = mObj.cityBank !== undefined && mObj.cityBank !== null ? String(mObj.cityBank).trim() : '';
  var bkashVal = mObj.bkash !== undefined && mObj.bkash !== null ? String(mObj.bkash).trim() : '';
  var nagadVal = mObj.nagad !== undefined && mObj.nagad !== null ? String(mObj.nagad).trim() : '';
  var cashVal = mObj.cash !== undefined && mObj.cash !== null ? String(mObj.cash).trim() : '';
  var walletVal = mObj.moneyBag !== undefined && mObj.moneyBag !== null ? String(mObj.moneyBag).trim() : '';

  var lastRow = sheet.getLastRow();
  var foundRow = -1;
  if (lastRow >= 3 && sheet.getMaxColumns() >= 59) {
    var vals = sheet.getRange(3, 54, lastRow - 2, 1).getValues();
    for (var i = 0; i < vals.length; i++) {
      var existingM = parseLabelString(vals[i][0]) || String(vals[i][0] || '').trim();
      if (existingM.toLowerCase() === cleanKey) {
        foundRow = i + 3;
        break;
      }
    }
  }

  var rowValues = [[cleanMonth, bankVal, bkashVal, nagadVal, cashVal, walletVal]];
  if (foundRow > 0) {
    sheet.getRange(foundRow, 54, 1, 6).setValues(rowValues);
  } else {
    var targetRow = getNextEmptyRowInRange(sheet, 54, 6);
    sheet.getRange(targetRow, 54, 1, 6).setValues(rowValues);
  }
}

function readPocketAuditFromRange(sheet) {
  var result = {};
  if (sheet.getMaxColumns() < 59) return result;
  var lastRow = sheet.getLastRow();
  if (lastRow < 3) return result;

  var vals = sheet.getRange(3, 54, lastRow - 2, 6).getValues();
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var mLabel = parseLabelString(r[0]) || String(r[0] || '').trim();
    if (!mLabel || mLabel.toLowerCase() === 'month' || mLabel.toLowerCase() === 'pocket audit') continue;
    result[mLabel] = {
      cityBank: r[1] !== '' && r[1] !== null && r[1] !== undefined ? String(r[1]) : '',
      bkash: r[2] !== '' && r[2] !== null && r[2] !== undefined ? String(r[2]) : '',
      nagad: r[3] !== '' && r[3] !== null && r[3] !== undefined ? String(r[3]) : '',
      cash: r[4] !== '' && r[4] !== null && r[4] !== undefined ? String(r[4]) : '',
      moneyBag: r[5] !== '' && r[5] !== null && r[5] !== undefined ? String(r[5]) : ''
    };
  }
  return result;
}

// ----------------------------------------------------
// ৯. BAJAR LIST ফাংশনস (BI:BM কলাম, Cols 61-65)
//    Date | Category | Products | Quantity | Amount
//    প্রতিটি তারিখের গ্রুপের শেষে Total ফর্মুলা রো থাকবে
// ----------------------------------------------------

function ensureBajarListHeaders(sheet) {
  if (sheet.getMaxColumns() < 65) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 65 - sheet.getMaxColumns());
  }
  var r1 = String(sheet.getRange(1, 61).getValue() || '').trim();
  var r2 = String(sheet.getRange(2, 61).getValue() || '').trim();
  if (r1.toLowerCase() !== 'bajar list' || r2.toLowerCase() !== 'date') {
    try { sheet.getRange(1, 61, 1, 5).breakApart(); } catch (e) {}
    sheet.getRange(1, 61, 1, 5).merge().setValue('Bajar List').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, 61, 1, 5).setValues([['Date', 'Category', 'Products', 'Quantity', 'Amount']])
      .setFontWeight('bold').setHorizontalAlignment('center');
    try {
      sheet.getRange(1, 61, 2, 5).setBorder(true, true, true, true, true, true);
      sheet.getRange(1, 61, Math.max(sheet.getMaxRows(), 50), 1).setNumberFormat('@');
    } catch (e) {}
  }
}

function saveBajarListToRange(sheet, itemsArray) {
  ensureBajarListHeaders(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3 && sheet.getMaxColumns() >= 65) {
    sheet.getRange(3, 61, lastRow - 2, 5).clearContent().setBorder(false, false, false, false, false, false).setFontWeight('normal');
  }

  if (!Array.isArray(itemsArray) || itemsArray.length === 0) return;

  // Group items by normalized date
  var groupMap = {};
  var dateOrder = [];
  for (var i = 0; i < itemsArray.length; i++) {
    var it = itemsArray[i];
    if (!it || !it.product) continue;
    var dStr = formatDateVal(it.date) || String(it.date || '').trim();
    if (!dStr) continue;
    if (!groupMap[dStr]) {
      groupMap[dStr] = [];
      dateOrder.push(dStr);
    }
    groupMap[dStr].push({
      date: dStr,
      category: String(it.category || 'Grocery').trim(),
      product: String(it.product || '').trim(),
      quantity: String(it.quantity || '').trim(),
      amount: Number(String(it.amount || 0).replace(/,/g, '')) || 0
    });
  }

  dateOrder.sort();

  var rowsToWrite = [];
  var totalRowOffsets = [];
  var dataRanges = [];

  for (var g = 0; g < dateOrder.length; g++) {
    var gDate = dateOrder[g];
    var list = groupMap[gDate];
    if (!list || list.length === 0) continue;

    var startSheetRow = 3 + rowsToWrite.length;
    for (var j = 0; j < list.length; j++) {
      var item = list[j];
      rowsToWrite.push([item.date, item.category, item.product, item.quantity, item.amount]);
    }
    var endSheetRow = 3 + rowsToWrite.length - 1;
    dataRanges.push({ start: startSheetRow, end: endSheetRow });

    var totalOffset = rowsToWrite.length;
    rowsToWrite.push(['Total', '', '', '', '=SUM(BM' + startSheetRow + ':BM' + endSheetRow + ')']);
    totalRowOffsets.push(totalOffset);

    if (g < dateOrder.length - 1) {
      rowsToWrite.push(['', '', '', '', '']);
    }
  }

  if (rowsToWrite.length > 0) {
    sheet.getRange(3, 61, rowsToWrite.length, 5).setValues(rowsToWrite);
    try {
      sheet.getRange(3, 61, rowsToWrite.length, 1).setNumberFormat('@');
      sheet.getRange(3, 65, rowsToWrite.length, 1).setNumberFormat('#,##0');
      for (var d = 0; d < dataRanges.length; d++) {
        var dr = dataRanges[d];
        sheet.getRange(dr.start, 61, dr.end - dr.start + 2, 5).setBorder(true, true, true, true, true, true);
      }
      for (var t = 0; t < totalRowOffsets.length; t++) {
        sheet.getRange(3 + totalRowOffsets[t], 61, 1, 5).setFontWeight('bold');
      }
    } catch (e) {}
  }
}

function readBajarListFromRange(sheet) {
  var list = [];
  if (sheet.getMaxColumns() < 65) return list;
  var lastRow = sheet.getLastRow();
  if (lastRow < 3) return list;

  var vals = sheet.getRange(3, 61, lastRow - 2, 5).getValues();
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var rawDate = r[0];
    var dateStr = formatDateVal(rawDate) || String(rawDate || '').trim();
    var category = String(r[1] || '').trim();
    var product = String(r[2] || '').trim();
    var quantity = String(r[3] || '').trim();
    var amount = Number(String(r[4] || 0).replace(/,/g, '')) || 0;

    if (!dateStr || dateStr.toLowerCase() === 'total' || dateStr.toLowerCase() === 'date' || dateStr.toLowerCase() === 'bajar list') {
      continue;
    }
    if (!product) continue;

    list.push({
      id: 'bajar_sheet_' + (i + 3),
      date: dateStr,
      category: category || 'Grocery',
      product: product,
      quantity: quantity,
      amount: amount
    });
  }
  return list;
}

// ----------------------------------------------------
// ১০. BAJAR ITEMS (Custom Catalog) ফাংশনস (BO:BQ কলাম, Cols 67-69)
//     Category | Product | Unit
// ----------------------------------------------------

function ensureBajarCatalogHeaders(sheet) {
  if (sheet.getMaxColumns() < 69) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 69 - sheet.getMaxColumns());
  }
  var r1 = String(sheet.getRange(1, 67).getValue() || '').trim();
  var r2 = String(sheet.getRange(2, 67).getValue() || '').trim();
  if (r1.toLowerCase() !== 'bajar items' || r2.toLowerCase() !== 'category') {
    try { sheet.getRange(1, 67, 1, 3).breakApart(); } catch (e) {}
    sheet.getRange(1, 67, 1, 3).merge().setValue('Bajar Items').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, 67, 1, 3).setValues([['Category', 'Product', 'Unit']])
      .setFontWeight('bold').setHorizontalAlignment('center');
    try {
      sheet.getRange(1, 67, 2, 3).setBorder(true, true, true, true, true, true);
    } catch (e) {}
  }
}

function saveBajarCatalogToRange(sheet, itemsArray) {
  ensureBajarCatalogHeaders(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3 && sheet.getMaxColumns() >= 69) {
    sheet.getRange(3, 67, lastRow - 2, 3).clearContent().setBorder(false, false, false, false, false, false).setFontWeight('normal');
  }
  if (!Array.isArray(itemsArray) || itemsArray.length === 0) return;

  var seen = {};
  var rowsToWrite = [];
  for (var i = 0; i < itemsArray.length; i++) {
    var it = itemsArray[i];
    if (!it) continue;
    var cat = String(it.category || 'Grocery').trim();
    var prod = String(it.product || '').trim();
    var unit = String(it.unit || 'pcs').trim();
    if (!prod) continue;
    var key = cat.toLowerCase() + '___' + prod.toLowerCase();
    if (seen[key]) continue;
    seen[key] = true;
    rowsToWrite.push([cat, prod, unit]);
  }

  if (rowsToWrite.length > 0) {
    sheet.getRange(3, 67, rowsToWrite.length, 3).setValues(rowsToWrite);
    try {
      sheet.getRange(3, 67, rowsToWrite.length, 3).setBorder(true, true, true, true, true, true);
    } catch (e) {}
  }
}

function readBajarCatalogFromRange(sheet) {
  var list = [];
  if (sheet.getMaxColumns() < 69) return list;
  var lastRow = sheet.getLastRow();
  if (lastRow < 3) return list;

  var vals = sheet.getRange(3, 67, lastRow - 2, 3).getValues();
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var cat = String(r[0] || '').trim();
    var prod = String(r[1] || '').trim();
    var unit = String(r[2] || '').trim();
    if (!prod || cat.toLowerCase() === 'category' || cat.toLowerCase() === 'bajar items') continue;
    list.push({
      id: 'custom_sheet_' + (i + 3),
      category: cat || 'Grocery',
      product: prod,
      unit: unit || 'pcs',
      isCustom: true
    });
  }
  return list;
}

// ----------------------------------------------------
// ১১. 365 MONEY PLANT SETTINGS (BS:BT, Cols 71-72) ও DATA (BV:BZ, Cols 74-78)
//     BS:BT -> Key | Value (startDate)
//     BU    -> ফাঁকা সেপারেটর কলাম (Col 73)
//     BV:BZ -> Day | Date | Amount | Status | TxID
// ----------------------------------------------------

function parseMoneyPlantDayFromNote(note) {
  var str = String(note || '');
  if (!str || str.indexOf('365') === -1) return 0;
  var m = str.match(/365\s*money\s*plant\s*[-–:]\s*day\s*(\d{1,3})(?:\D|$)/i);
  if (!m) return 0;
  var dayNum = parseInt(m[1], 10);
  return (dayNum >= 1 && dayNum <= 365) ? dayNum : 0;
}

function ensureMoneyPlantHeaders(sheet) {
  if (sheet.getMaxColumns() < 72) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 72 - sheet.getMaxColumns());
  }
  var r1 = String(sheet.getRange(1, 71).getValue() || '').trim();
  var r2 = String(sheet.getRange(2, 71).getValue() || '').trim();
  if (r1.toLowerCase() !== '365 money plant' || r2.toLowerCase() !== 'key') {
    try { sheet.getRange(1, 71, 1, 2).breakApart(); } catch (e) {}
    sheet.getRange(1, 71, 1, 2).merge().setValue('365 Money Plant').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, 71, 1, 2).setValues([['Key', 'Value']])
      .setFontWeight('bold').setHorizontalAlignment('center');
    try {
      sheet.getRange(1, 71, 2, 2).setBorder(true, true, true, true, true, true);
      sheet.getRange(3, 72, Math.max(sheet.getMaxRows() - 2, 10), 1).setNumberFormat('@');
    } catch (e) {}
  }
  ensureMoneyPlantDataHeaders(sheet);
}

function ensureMoneyPlantDataHeaders(sheet) {
  if (sheet.getMaxColumns() < 78) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 78 - sheet.getMaxColumns());
  }
  var r1 = String(sheet.getRange(1, 74).getValue() || '').trim();
  var r2 = String(sheet.getRange(2, 74).getValue() || '').trim();
  if (r1.toLowerCase() !== 'money plant data' || r2.toLowerCase() !== 'day') {
    try { sheet.getRange(1, 74, 1, 5).breakApart(); } catch (e) {}
    sheet.getRange(1, 74, 1, 5).merge().setValue('Money Plant Data').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, 74, 1, 5).setValues([['Day', 'Date', 'Amount', 'Status', 'TxID']])
      .setFontWeight('bold').setHorizontalAlignment('center');
    try {
      sheet.getRange(1, 74, 2, 5).setBorder(true, true, true, true, true, true);
      var rowsCount = Math.max(sheet.getMaxRows() - 2, 10);
      sheet.getRange(3, 75, rowsCount, 1).setNumberFormat('@');
      sheet.getRange(3, 78, rowsCount, 1).setNumberFormat('@');
    } catch (e) {}
  }
}

function upsertMoneyPlantDayToRange(sheet, day, dateStr, amount, status, txId) {
  ensureMoneyPlantDataHeaders(sheet);
  var dayNum = parseInt(day, 10);
  if (!dayNum || dayNum < 1 || dayNum > 365) return false;
  var cleanDate = formatDateVal(dateStr) || String(dateStr || '').trim();
  if (!cleanDate) return false;
  var cleanAmt = Math.abs(Number(amount !== undefined ? amount : dayNum)) || dayNum;
  var cleanStatus = String(status || 'Paid').trim() || 'Paid';
  var cleanTxId = String(txId || '').trim();

  var lastRow = sheet.getLastRow();
  var foundRow = -1;
  var firstEmptyRow = -1;
  var nonEmptyEndRow = 2;
  if (lastRow >= 3 && sheet.getMaxColumns() >= 78) {
    var vals = sheet.getRange(3, 74, lastRow - 2, 5).getValues();
    for (var i = 0; i < vals.length; i++) {
      var rDay = parseInt(vals[i][0], 10);
      var rTxId = String(vals[i][4] || '').trim();
      var isEmpty = !vals[i][0] && !vals[i][1] && !vals[i][2] && !vals[i][3] && !vals[i][4];
      if (!isEmpty) {
        nonEmptyEndRow = i + 3;
      } else if (firstEmptyRow === -1) {
        firstEmptyRow = i + 3;
      }
      if ((cleanTxId && rTxId && rTxId === cleanTxId) || rDay === dayNum) {
        foundRow = i + 3;
        break;
      }
    }
  }

  var targetRow = foundRow > 0 ? foundRow : (firstEmptyRow > 0 ? firstEmptyRow : (nonEmptyEndRow + 1));

  try {
    sheet.getRange(targetRow, 75).setNumberFormat('@');
    sheet.getRange(targetRow, 78).setNumberFormat('@');
  } catch (e) {}
  var rowRange = sheet.getRange(targetRow, 74, 1, 5);
  rowRange.setValues([[dayNum, cleanDate, cleanAmt, cleanStatus, cleanTxId]]);
  try {
    rowRange.setBorder(true, true, true, true, true, true);
  } catch (e) {}
  return true;
}

function deleteMoneyPlantDayFromRange(sheet, day, txId) {
  if (sheet.getMaxColumns() < 78) return false;
  var lastRow = sheet.getLastRow();
  if (lastRow < 3) return false;

  var targetDay = parseInt(day, 10) || 0;
  var targetTxId = String(txId || '').trim();
  if (!targetDay && !targetTxId) return false;

  var vals = sheet.getRange(3, 74, lastRow - 2, 5).getValues();
  var removed = false;
  for (var i = vals.length - 1; i >= 0; i--) {
    var rDay = parseInt(vals[i][0], 10) || 0;
    var rTxId = String(vals[i][4] || '').trim();
    var matchByTx = targetTxId && rTxId && rTxId === targetTxId;
    var matchByDay = !targetTxId && targetDay > 0 && rDay === targetDay;
    if (matchByTx || matchByDay || (targetDay > 0 && rDay === targetDay && !rTxId)) {
      sheet.getRange(i + 3, 74, 1, 5).deleteCells(SpreadsheetApp.Dimension.ROWS);
      removed = true;
    }
  }
  return removed;
}

function saveMoneyPlantDataToRange(sheet, daysArray) {
  ensureMoneyPlantDataHeaders(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3 && sheet.getMaxColumns() >= 78) {
    sheet.getRange(3, 74, lastRow - 2, 5).clearContent().setBorder(false, false, false, false, false, false);
  }
  if (!Array.isArray(daysArray) || daysArray.length === 0) return;

  var seenDay = {};
  var rowsToWrite = [];
  for (var i = 0; i < daysArray.length; i++) {
    var item = daysArray[i];
    if (!item) continue;
    var dNum = parseInt(item.day, 10);
    var dDate = formatDateVal(item.date) || String(item.date || '').trim();
    if (!dNum || dNum < 1 || dNum > 365 || !dDate) continue;
    if (seenDay[dNum]) continue;
    seenDay[dNum] = true;
    var dAmt = Math.abs(Number(item.amount !== undefined ? item.amount : dNum)) || dNum;
    var dStatus = String(item.status || 'Paid').trim() || 'Paid';
    var dTxId = String(item.txId || item.id || '').trim();
    rowsToWrite.push([dNum, dDate, dAmt, dStatus, dTxId]);
  }

  rowsToWrite.sort(function(a, b) { return a[0] - b[0]; });
  if (rowsToWrite.length > 0) {
    try {
      sheet.getRange(3, 75, rowsToWrite.length, 1).setNumberFormat('@');
      sheet.getRange(3, 78, rowsToWrite.length, 1).setNumberFormat('@');
    } catch (e) {}
    var range = sheet.getRange(3, 74, rowsToWrite.length, 5);
    range.setValues(rowsToWrite);
    try {
      range.setBorder(true, true, true, true, true, true);
    } catch (e) {}
  }
}

function readMoneyPlantDataFromRange(sheet) {
  var list = [];
  if (sheet.getMaxColumns() < 78) return list;
  var lastRow = sheet.getLastRow();
  if (lastRow < 3) return list;

  var vals = sheet.getRange(3, 74, lastRow - 2, 5).getValues();
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var dayNum = parseInt(r[0], 10);
    if (!dayNum || dayNum < 1 || dayNum > 365) continue;
    var dateStr = formatDateVal(r[1]) || String(r[1] || '').trim();
    if (!dateStr) continue;
    var amount = Math.abs(Number(String(r[2] || dayNum).replace(/,/g, ''))) || dayNum;
    var status = String(r[3] || 'Paid').trim() || 'Paid';
    var txId = String(r[4] || '').trim();
    list.push({
      day: dayNum,
      date: dateStr,
      amount: amount,
      status: status,
      txId: txId
    });
  }
  return list;
}

function saveMoneyPlantStartDateToRange(sheet, startDate) {
  ensureMoneyPlantHeaders(sheet);
  var cleanDate = formatDateVal(startDate) || String(startDate || '').trim();
  if (!cleanDate) return '';

  var lastRow = sheet.getLastRow();
  var foundRows = [];
  if (lastRow >= 3 && sheet.getMaxColumns() >= 72) {
    var vals = sheet.getRange(3, 71, lastRow - 2, 1).getValues();
    for (var i = 0; i < vals.length; i++) {
      var k = String(vals[i][0] || '').trim().toLowerCase();
      if (k === 'startdate' || k === 'start_date' || k === 'start date') {
        foundRows.push(i + 3);
      }
    }
  }

  var targetRow = foundRows.length > 0 ? foundRows[0] : 3;
  // Clear any duplicate startDate rows so BS:BT always keeps one fixed value
  for (var j = 1; j < foundRows.length; j++) {
    try {
      sheet.getRange(foundRows[j], 71, 1, 2).clearContent();
    } catch (e) {}
  }

  var cellRange = sheet.getRange(targetRow, 71, 1, 2);
  try {
    sheet.getRange(targetRow, 72).setNumberFormat('@');
  } catch (e) {}
  cellRange.setValues([['startDate', cleanDate]]);
  try {
    cellRange.setBorder(true, true, true, true, true, true);
  } catch (e) {}
  try { SpreadsheetApp.flush(); } catch (e) {}
  return cleanDate;
}

function readMoneyPlantStartDateFromRange(sheet) {
  if (sheet.getMaxColumns() < 72) return '';
  var lastRow = sheet.getLastRow();
  if (lastRow < 3) return '';

  var range = sheet.getRange(3, 71, lastRow - 2, 2);
  var vals = range.getValues();
  var dispVals = range.getDisplayValues();
  for (var i = 0; i < vals.length; i++) {
    var k = String(vals[i][0] || dispVals[i][0] || '').trim().toLowerCase();
    if (k === 'startdate' || k === 'start_date' || k === 'start date') {
      var disp = String(dispVals[i][1] || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(disp)) return disp;
      var fromRaw = formatDateVal(vals[i][1]);
      if (/^\d{4}-\d{2}-\d{2}$/.test(fromRaw)) return fromRaw;
      var fromDisp = formatDateVal(disp);
      if (/^\d{4}-\d{2}-\d{2}$/.test(fromDisp)) return fromDisp;
      return fromRaw || disp;
    }
  }
  return '';
}

// ম্যানুয়াল টেস্ট বা শিট প্রাথমিক সেটআপের জন্য (Apps Script Editor থেকে সরাসরি রান করার জন্য)
function setupSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var mainSheet = getTargetSheet(ss, 'abujar287');
  ensureUnifiedTemplateHeaders(mainSheet);
  var syncedUsers = syncNonAdminForecastTabs(ss);
  Logger.log('Sheet setup complete! Synced non-admin forecast tabs: ' + syncedUsers);
}

// ====================================================================
// FCM HTTP v1 PUSH REMINDERS (Google Sheets-Driven, Calm 3h / Morning)
// ====================================================================
// Script Properties required (Project Settings -> Script Properties):
//   FCM_PROJECT_ID     : Your Firebase Project ID (e.g. spatial-mender-qbcxw)
//   FCM_CLIENT_EMAIL   : Service Account client_email from Firebase JSON key
//   FCM_PRIVATE_KEY    : Service Account private_key (keep \n newlines)
// Optional Script Properties:
//   FCM_CADENCE_HOURS     : 3 (default: every 3 hours) or 24 (morning-only)
//   FCM_MORNING_HOUR      : 9 (default: 9 AM local time)
//   FCM_QUIET_START_HOUR  : 22 (default: 10 PM — no night spam)
//   FCM_QUIET_END_HOUR    : 8 (default: 8 AM)
// ====================================================================

var FCM_TOKENS_SHEET_NAME = '_FCM_Tokens';

function ensureFcmTokensSheet_(ss) {
  var sh = ss.getSheetByName(FCM_TOKENS_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(FCM_TOKENS_SHEET_NAME);
    sh.getRange(1, 1, 1, 10).setValues([[
      'sheetTab', 'deviceId', 'fcmToken', 'platform', 'timezone',
      'cadenceHours', 'morningHour', 'enabled', 'updatedAt', 'lastError'
    ]]).setFontWeight('bold');
    try {
      sh.setFrozenRows(1);
      sh.hideSheet();
    } catch (e) {}
  }
  return sh;
}

function getFcmConfig_() {
  var props = PropertiesService.getScriptProperties();
  var projectId = String(props.getProperty('FCM_PROJECT_ID') || '').trim();
  var clientEmail = String(props.getProperty('FCM_CLIENT_EMAIL') || '').trim();
  var rawKey = String(props.getProperty('FCM_PRIVATE_KEY') || '').trim();
  var privateKey = rawKey.replace(/\\n/g, '\n');
  var defaultCadence = parseInt(props.getProperty('FCM_CADENCE_HOURS') || '3', 10);
  if (isNaN(defaultCadence) || defaultCadence < 1) defaultCadence = 3;
  var defaultMorning = parseInt(props.getProperty('FCM_MORNING_HOUR') || '9', 10);
  if (isNaN(defaultMorning) || defaultMorning < 0 || defaultMorning > 23) defaultMorning = 9;
  var quietStart = parseInt(props.getProperty('FCM_QUIET_START_HOUR') || '22', 10);
  var quietEnd = parseInt(props.getProperty('FCM_QUIET_END_HOUR') || '8', 10);
  return {
    configured: Boolean(projectId && clientEmail && privateKey),
    projectId: projectId,
    clientEmail: clientEmail,
    privateKey: privateKey,
    defaultCadenceHours: defaultCadence,
    defaultMorningHour: defaultMorning,
    quietStartHour: isNaN(quietStart) ? 22 : quietStart,
    quietEndHour: isNaN(quietEnd) ? 8 : quietEnd
  };
}

function upsertFcmToken_(ss, data) {
  var sheetTab = String(data.sheetTab || data.sheet || 'abujar287').trim();
  var deviceId = String(data.deviceId || '').trim() || ('dev_' + Date.now());
  var fcmToken = String(data.fcmToken || data.token || '').trim();
  if (!fcmToken) {
    return { result: 'error', message: 'Missing fcmToken' };
  }
  var platform = String(data.platform || 'android').trim();
  var timezone = String(data.timezone || ss.getSpreadsheetTimeZone() || 'Asia/Dhaka').trim();
  var cadenceHours = parseInt(data.cadenceHours, 10);
  if (isNaN(cadenceHours) || cadenceHours < 1 || cadenceHours > 24) cadenceHours = 3;
  var morningHour = parseInt(data.morningHour, 10);
  if (isNaN(morningHour) || morningHour < 5 || morningHour > 21) morningHour = 9;
  var enabled = data.enabled === false || String(data.enabled).toLowerCase() === 'false' ? 'No' : 'Yes';
  var nowIso = new Date().toISOString();

  var sh = ensureFcmTokensSheet_(ss);
  var lastRow = sh.getLastRow();
  var matchRow = -1;
  if (lastRow >= 2) {
    var rows = sh.getRange(2, 1, lastRow - 1, 3).getValues();
    for (var i = 0; i < rows.length; i++) {
      var rTab = String(rows[i][0] || '').trim().toLowerCase();
      var rDev = String(rows[i][1] || '').trim();
      var rTok = String(rows[i][2] || '').trim();
      if ((rTab === sheetTab.toLowerCase() && rDev === deviceId) || (rTab === sheetTab.toLowerCase() && rTok === fcmToken)) {
        matchRow = i + 2;
        break;
      }
    }
  }
  var targetRow = matchRow > 0 ? matchRow : (lastRow + 1);
  sh.getRange(targetRow, 1, 1, 10).setValues([[
    sheetTab, deviceId, fcmToken, platform, timezone,
    cadenceHours, morningHour, enabled, nowIso, ''
  ]]);
  return {
    result: 'success',
    sheetTab: sheetTab,
    deviceId: deviceId,
    enabled: enabled === 'Yes',
    cadenceHours: cadenceHours,
    morningHour: morningHour,
    message: 'FCM token registered in _FCM_Tokens'
  };
}

function unregisterFcmToken_(ss, data) {
  var sheetTab = String(data.sheetTab || data.sheet || '').trim().toLowerCase();
  var deviceId = String(data.deviceId || '').trim();
  var sh = ss.getSheetByName(FCM_TOKENS_SHEET_NAME);
  if (!sh || sh.getLastRow() < 2) {
    return { result: 'success', disabled: 0 };
  }
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues();
  var count = 0;
  for (var i = 0; i < vals.length; i++) {
    var rTab = String(vals[i][0] || '').trim().toLowerCase();
    var rDev = String(vals[i][1] || '').trim();
    if ((!sheetTab || rTab === sheetTab) && (!deviceId || rDev === deviceId)) {
      sh.getRange(i + 2, 8).setValue('No');
      sh.getRange(i + 2, 9).setValue(new Date().toISOString());
      count++;
    }
  }
  return { result: 'success', disabled: count };
}

function readFcmTokens_(ss) {
  var sh = ss.getSheetByName(FCM_TOKENS_SHEET_NAME);
  if (!sh || sh.getLastRow() < 2) return [];
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues();
  var list = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var tok = String(r[2] || '').trim();
    if (!tok) continue;
    list.push({
      rowNumber: i + 2,
      sheetTab: String(r[0] || '').trim(),
      deviceId: String(r[1] || '').trim(),
      fcmToken: tok,
      platform: String(r[3] || 'android').trim(),
      timezone: String(r[4] || ss.getSpreadsheetTimeZone() || 'Asia/Dhaka').trim(),
      cadenceHours: parseInt(r[5], 10) || 3,
      morningHour: (r[6] !== '' && !isNaN(parseInt(r[6], 10))) ? parseInt(r[6], 10) : 9,
      enabled: String(r[7] || 'Yes').trim().toLowerCase() !== 'no',
      updatedAt: String(r[8] || '').trim(),
      lastError: String(r[9] || '').trim()
    });
  }
  return list;
}

function getFcmStatus_(ss, sheetTab) {
  var cfg = getFcmConfig_();
  var tokens = readFcmTokens_(ss);
  var filterTab = String(sheetTab || '').trim().toLowerCase();
  var activeCount = 0;
  for (var i = 0; i < tokens.length; i++) {
    if (tokens[i].enabled && (!filterTab || tokens[i].sheetTab.toLowerCase() === filterTab)) {
      activeCount++;
    }
  }
  return {
    result: 'success',
    fcmConfigured: cfg.configured,
    activeTokens: activeCount,
    totalTokens: tokens.length,
    defaultCadenceHours: cfg.defaultCadenceHours,
    defaultMorningHour: cfg.defaultMorningHour,
    quietHours: cfg.quietStartHour + ':00-' + cfg.quietEndHour + ':00'
  };
}

function base64UrlEncode_(input) {
  var bytes = typeof input === 'string' ? Utilities.newBlob(input).getBytes() : input;
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function getFcmAccessToken_(cfg) {
  if (!cfg || !cfg.configured) {
    throw new Error('FCM Script Properties not configured (FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY)');
  }
  var cache = CacheService.getScriptCache();
  var cached = cache.get('fcm_oauth_access_token');
  if (cached) return cached;

  var nowSec = Math.floor(Date.now() / 1000);
  var header = base64UrlEncode_(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  var claimSet = base64UrlEncode_(JSON.stringify({
    iss: cfg.clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600
  }));
  var toSign = header + '.' + claimSet;
  var sigBytes = Utilities.computeRsaSha256Signature(toSign, cfg.privateKey);
  var jwt = toSign + '.' + base64UrlEncode_(sigBytes);

  var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    },
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  var body = JSON.parse(resp.getContentText() || '{}');
  if (code < 200 || code >= 300 || !body.access_token) {
    throw new Error('FCM OAuth token exchange failed (' + code + '): ' + (body.error_description || body.error || 'unknown'));
  }
  var ttl = Math.max(300, Math.min(3000, (Number(body.expires_in) || 3600) - 300));
  cache.put('fcm_oauth_access_token', body.access_token, ttl);
  return body.access_token;
}

function sendFcmV1Notification_(cfg, accessToken, fcmToken, title, body, dataObj, tag) {
  var url = 'https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId) + '/messages:send';
  var payload = {
    message: {
      token: fcmToken,
      notification: {
        title: String(title || 'হাত খরচ — Due Reminder'),
        body: String(body || '')
      },
      data: dataObj || {},
      android: {
        priority: 'HIGH',
        notification: {
          channel_id: 'hatkhoroc_due_reminders',
          tag: String(tag || 'hatkhoroc_due_today'),
          sound: 'default'
        }
      }
    }
  };
  var resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + accessToken },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  var text = resp.getContentText() || '';
  if (code >= 200 && code < 300) {
    return { ok: true, status: code };
  }
  var unregistered = text.indexOf('UNREGISTERED') !== -1 || text.indexOf('NOT_FOUND') !== -1;
  return { ok: false, status: code, unregistered: unregistered, error: text.substring(0, 240) };
}

function isQuietHour_(hour, quietStart, quietEnd) {
  if (quietStart === quietEnd) return false;
  if (quietStart > quietEnd) {
    return hour >= quietStart || hour < quietEnd;
  }
  return hour >= quietStart && hour < quietEnd;
}

function pruneOldFcmSentProps_(props, todayStr) {
  try {
    var all = props.getProperties();
    var keys = Object.keys(all);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k.indexOf('fcm_sent_') === 0 && k.indexOf('_' + todayStr + '_') === -1 && k.indexOf('_' + todayStr) === -1) {
        props.deleteProperty(k);
      }
    }
  } catch (e) {}
}

/**
 * Time-driven trigger entry point:
 * Reads pending tasks due TODAY from Google Sheets (X:AJ), respects calm 3h / morning cadence,
 * quiet hours, deduplication/cooldown, groups multiple due items into 1 calm push, and sends via FCM HTTP v1.
 * Stops automatically once a task is marked completed/paid or deleted.
 */
function sendDueTaskFcmReminders(forceIgnoreCooldown) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var cfg = getFcmConfig_();
  if (!cfg.configured) {
    Logger.log('[FCM] Skipped: Configure FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY in Script Properties.');
    return { result: 'unconfigured', sent: 0 };
  }

  var allTokens = readFcmTokens_(ss);
  var activeTokens = [];
  for (var t = 0; t < allTokens.length; t++) {
    if (allTokens[t].enabled) activeTokens.push(allTokens[t]);
  }
  if (activeTokens.length === 0) {
    Logger.log('[FCM] No active device tokens in _FCM_Tokens.');
    return { result: 'no_tokens', sent: 0 };
  }

  var accessToken = getFcmAccessToken_(cfg);
  var props = PropertiesService.getScriptProperties();
  var tokensSheet = ensureFcmTokensSheet_(ss);
  var nowDate = new Date();
  var nowMs = nowDate.getTime();
  var defaultTz = ss.getSpreadsheetTimeZone() || 'Asia/Dhaka';
  var todayDefault = Utilities.formatDate(nowDate, defaultTz, 'yyyy-MM-dd');
  pruneOldFcmSentProps_(props, todayDefault);

  // Cache tasks per sheetTab so we read each tab once
  var taskCache = {};
  var sentCount = 0;

  for (var i = 0; i < activeTokens.length; i++) {
    var dev = activeTokens[i];
    var tz = dev.timezone || defaultTz;
    var todayStr = Utilities.formatDate(nowDate, tz, 'yyyy-MM-dd');
    var currentHour = parseInt(Utilities.formatDate(nowDate, tz, 'H'), 10);
    var cadenceHours = dev.cadenceHours || cfg.defaultCadenceHours || 3;
    var morningHour = dev.morningHour || cfg.defaultMorningHour || 9;

    if (!forceIgnoreCooldown && isQuietHour_(currentHour, cfg.quietStartHour, cfg.quietEndHour)) {
      continue;
    }

    var tabKey = dev.sheetTab.toLowerCase();
    if (!taskCache[tabKey]) {
      var targetSheet = getTargetSheet(ss, dev.sheetTab, true);
      taskCache[tabKey] = targetSheet ? readTasksFromRange(targetSheet, ss) : [];
    }
    var tabTasks = taskCache[tabKey];

    // Strict filter: ONLY tasks matching today's date, still pending/unpaid, and autoNotify enabled
    var dueToday = [];
    for (var j = 0; j < tabTasks.length; j++) {
      var tk = tabTasks[j];
      if (!tk || tk.status !== 'pending' || tk.autoNotify === false) continue;
      if (tk.dueDate !== todayStr) continue;
      var dueHour = 9;
      if (tk.dueTime && tk.dueTime.indexOf(':') !== -1) {
        var parsedH = parseInt(tk.dueTime.split(':')[0], 10);
        if (!isNaN(parsedH)) dueHour = parsedH;
      }
      var earliestHour = Math.min(morningHour, dueHour);
      if (forceIgnoreCooldown || currentHour >= earliestHour) {
        dueToday.push(tk);
      }
    }

    if (dueToday.length === 0) continue;

    // Cooldown & slot-based deduplication per device + day
    var slot = Math.floor(currentHour / Math.max(1, cadenceHours));
    var devSlotKey = 'fcm_sent_' + tabKey + '_' + dev.deviceId + '_' + todayStr + '_s' + slot;
    var devLastKey = 'fcm_sent_' + tabKey + '_' + dev.deviceId + '_' + todayStr + '_last';
    var cooldownMs = Math.max(60, (cadenceHours * 60) - 15) * 60 * 1000;
    var lastSentMs = parseInt(props.getProperty(devLastKey) || '0', 10) || 0;

    if (!forceIgnoreCooldown) {
      if (props.getProperty(devSlotKey)) continue;
      if (lastSentMs > 0 && (nowMs - lastSentMs) < cooldownMs) continue;
    }

    // Build one calm grouped notification (no buzzing spam)
    var title = '';
    var body = '';
    var totalAmt = 0;
    for (var m = 0; m < dueToday.length; m++) {
      totalAmt += Number(dueToday[m].amount || 0);
    }

    if (dueToday.length === 1) {
      var one = dueToday[0];
      title = 'আজকের ডিউ: ' + one.title;
      var parts = [];
      if (one.amount > 0) parts.push('৳' + Number(one.amount).toLocaleString());
      if (one.dueTime) parts.push(one.dueTime);
      if (one.notes) parts.push(one.notes.substring(0, 80));
      body = parts.join(' • ') || ('তারিখ: ' + todayStr);
    } else {
      title = 'আজকের ' + dueToday.length + 'টি ডিউ বাকি' + (totalAmt > 0 ? ' (৳' + totalAmt.toLocaleString() + ')' : '');
      var preview = [];
      for (var p = 0; p < Math.min(3, dueToday.length); p++) {
        var it = dueToday[p];
        preview.push(it.title + (it.amount > 0 ? ' ৳' + Number(it.amount).toLocaleString() : ''));
      }
      if (dueToday.length > 3) preview.push('+' + (dueToday.length - 3) + ' more');
      body = preview.join(' • ');
    }

    var primaryTask = dueToday[0];
    var tag = 'due-' + tabKey + '-' + todayStr;
    var res = sendFcmV1Notification_(cfg, accessToken, dev.fcmToken, title, body, {
      targetTab: 'upcoming_cost',
      taskId: String(primaryTask.id || ''),
      dueDate: todayStr,
      dedupKey: String(primaryTask.id || '') + '_' + todayStr,
      count: String(dueToday.length),
      url: '/?tab=upcoming_cost'
    }, tag);

    if (res.ok) {
      sentCount++;
      props.setProperty(devSlotKey, String(nowMs));
      props.setProperty(devLastKey, String(nowMs));
      tokensSheet.getRange(dev.rowNumber, 10).setValue('');
    } else {
      tokensSheet.getRange(dev.rowNumber, 10).setValue(String(res.error || 'send_failed').substring(0, 200));
      if (res.unregistered) {
        tokensSheet.getRange(dev.rowNumber, 8).setValue('No');
      }
    }
  }

  Logger.log('[FCM] Completed run. Sent: ' + sentCount);
  return { result: 'success', sent: sentCount };
}

function sendTestFcmForTab_(ss, sheetTab, deviceId) {
  var cfg = getFcmConfig_();
  if (!cfg.configured) {
    return { result: 'error', message: 'FCM Script Properties (FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY) are not configured.' };
  }
  var all = readFcmTokens_(ss);
  var filterTab = String(sheetTab || '').trim().toLowerCase();
  var targets = [];
  for (var i = 0; i < all.length; i++) {
    if (!all[i].enabled) continue;
    if (filterTab && all[i].sheetTab.toLowerCase() !== filterTab) continue;
    if (deviceId && all[i].deviceId !== deviceId) continue;
    targets.push(all[i]);
  }
  if (targets.length === 0) {
    return { result: 'error', message: 'No registered active FCM device token found for tab: ' + sheetTab };
  }
  var accessToken = getFcmAccessToken_(cfg);
  var tokensSheet = ensureFcmTokensSheet_(ss);
  var sent = 0;
  for (var j = 0; j < targets.length; j++) {
    var d = targets[j];
    var res = sendFcmV1Notification_(
      cfg,
      accessToken,
      d.fcmToken,
      'হাত খরচ — FCM টেস্ট সফল',
      'অ্যাপ বন্ধ থাকলেও Google Sheets থেকে পুশ নোটিফিকেশন কাজ করছে!',
      { targetTab: 'upcoming_cost', url: '/?tab=upcoming_cost' },
      'hatkhoroc_fcm_test'
    );
    if (res.ok) {
      sent++;
      tokensSheet.getRange(d.rowNumber, 10).setValue('');
    } else {
      tokensSheet.getRange(d.rowNumber, 10).setValue(String(res.error || 'send_failed').substring(0, 200));
      if (res.unregistered) tokensSheet.getRange(d.rowNumber, 8).setValue('No');
    }
  }
  return { result: sent > 0 ? 'success' : 'error', sent: sent };
}

/**
 * Run ONCE from Apps Script Editor to remove duplicate triggers and install a calm every-3-hours trigger.
 */
function setupFcmEvery3HoursTrigger() {
  clearFcmTriggers();
  ScriptApp.newTrigger('sendDueTaskFcmReminders')
    .timeBased()
    .everyHours(3)
    .create();
  PropertiesService.getScriptProperties().setProperty('FCM_CADENCE_HOURS', '3');
  Logger.log('[FCM] Installed time-driven trigger: every 3 hours.');
}

/**
 * Optional: Run ONCE from Apps Script Editor for a calm morning-only daily reminder (default 9 AM).
 */
function setupFcmMorningTrigger(hour) {
  var targetHour = (typeof hour === 'number' && hour >= 5 && hour <= 21) ? hour : 9;
  clearFcmTriggers();
  ScriptApp.newTrigger('sendDueTaskFcmReminders')
    .timeBased()
    .everyDays(1)
    .atHour(targetHour)
    .create();
  PropertiesService.getScriptProperties().setProperty('FCM_CADENCE_HOURS', '24');
  PropertiesService.getScriptProperties().setProperty('FCM_MORNING_HOUR', String(targetHour));
  Logger.log('[FCM] Installed morning-only daily trigger at hour: ' + targetHour);
}

function clearFcmTriggers() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'sendDueTaskFcmReminders') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

function testSendFcmRemindersNow() {
  var res = sendDueTaskFcmReminders(true);
  Logger.log('[FCM] Manual test result: ' + JSON.stringify(res));
}

