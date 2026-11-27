# Chichewa review sheet

Drafted language: Chichewa (Chinyanja), code `ny`. Source: `apps/web/src/i18n/ny.ts` (English in `en.ts`).
For a native speaker: please fill the **check** column (ok / change to ...) and send corrections back; edit `ny.ts` to apply.

Kept as-is on purpose: The Blueprint Gym, MWK, Airtel Money, TNM Mpamba, plan names entered by the owner, member names. Day and month names are in `ny.ts` (`NY_DAYS`, `NY_MONTHS_SHORT`): Lamlungu, Lolemba, Lachiwiri, Lachitatu, Lachinayi, Lachisanu, Loweruka; Jan, Feb, Mar, Epu, Mey, Jun, Jul, Oga, Sep, Oku, Nov, Dis.

## Least sure (please check first)

Resolved: owner chose "Malipiro" for Payments (Ndalama kept for money/amount).

| Keys | Question |
|---|---|
| status.daysLeft / status.expiredAgo | Chips are kept very short ("5d atsala" = 5d left, "Yatha 3d" = expired 3d). Is "d" understood, or write "masiku"? Space is tight on phone rows. |
| tab.checkin / checkin.title | "Kulowa" (entering) for Check-in; button "Lowetsani" (let them in); "Kutuluka" for Check out. Is there a more usual gym word? |
| status.active / checkin.stateActive | "Akugwira" / "AKUGWIRA" for an active (valid) membership. Resolved: Owner chose "Akumabwera". |
| home.didntCheckOut / missing.title | "Anaiwala kutuluka" (forgot to check out). |
| home.checkins | "Olowa" (those who entered) as the label for the check-in count. |
| time.h / time.min | "ola" (hour) and "mph" (short for mphindi, minutes). |
| method.cash | Kept "Cash" (commonly used). Alternative: "Ndalama zamanja". |
| home.expiringSoon / status.expiring | "Akutha posachedwa" / "Akutha" for expiring soon. |
| profile.tabAttendance | "Kubwera" (coming/visits) for the Attendance tab. |
| status.owing / status.owes | "Ngongole" (debt) for Owing; profile says "Ali ndi ngongole ya ...". |
| forms.reference | "Nambala ya transaction" for the mobile-money transaction ID. |
| receipt.void / status.voided | "Yaletsedwa / Letsani" (cancelled) for void. |
| common.method | "Njira yolipirira" (way of paying). |
| more.management / login.subtitle | "Malo oyang’anira" for Management portal. |
| checkin.renewNow / profile.renew | "Longezani" (extend) for Renew. Resolved: owner chose "Kuyambilanso". |
| profile.tabInfo | "Zambiri" (details/info). |
| err.* messages | All API error texts are translated on the client; please read them once. |

Owner-chosen terms used in the new strings: Active = "Akumabwera", Renew = "Kuyambilanso", Payments = "Malipiro". Newly drafted words to check first: Manejala (manager), Mwini (owner), Akaunti yanga (my account), Kubwezeretsa (reactivate).

## All strings

`{n}`, `{name}` etc. are filled in by the app. Keys ending `_one`/`_other` are singular/plural forms.

| Key | English | Chichewa | check |
|---|---|---|---|
| `app.loading` | Loading… | Ikutsegula… |  |
| `app.mainNav` | Main | Menyu yaikulu |  |
| `app.back` | Back | Bwererani |  |
| `tab.home` | Home | Kunyumba |  |
| `tab.checkin` | Check-in | Kulowa |  |
| `tab.members` | Members | Mamembala |  |
| `tab.payments` | Payments | Malipiro | ✓ owner |
| `tab.more` | More | Zina |  |
| `common.cancel` | Cancel | Letsani |  |
| `common.save` | Save | Sungani |  |
| `common.saving` | Saving… | Ikusunga… |  |
| `common.edit` | Edit | Sinthani |  |
| `common.disable` | Disable | Zimitsani |  |
| `common.enable` | Enable | Yatsani |  |
| `common.today` | Today | Lero |  |
| `common.thisMonth` | This month | Mwezi uno |  |
| `common.name` | Name | Dzina |  |
| `common.fullName` | Full name | Dzina lonse |  |
| `common.phone` | Phone | Foni |  |
| `common.gender` | Gender | Jenda |  |
| `common.male` | Male | Mwamuna |  |
| `common.female` | Female | Mkazi |  |
| `common.status` | Status | Mkhalidwe |  |
| `common.method` | Method | Njira yolipirira |  |
| `common.plan` | Plan | Pulani |  |
| `common.member` | Member | Membala |  |
| `common.date` | Date | Tsiku |  |
| `common.loading` | Loading… | Ikutsegula… |  |
| `common.you` | (you) | (inu) |  |
| `common.disabledSuffix` | ·· disabled |  · yazimitsidwa |  |
| `common.offSuffix` | ·(off) |  (yazimitsidwa) |  |
| `common.days_one` | {n} day | Tsiku {n} |  |
| `common.days_other` | {n} days | Masiku {n} |  |
| `status.all` | All | Onse |  |
| `status.active` | Active | Akumabwera | ✓ owner |
| `status.expiring` | Expiring | Akutha |  |
| `status.expired` | Expired | Yatha |  |
| `status.owing` | Owing | Ngongole |  |
| `status.noPlan` | No plan | Alibe pulani |  |
| `status.expiredAgo` | Expired {n}d ago | Yatha {n}d |  |
| `status.endsToday` | Ends today | Ikutha lero |  |
| `status.daysLeft` | {n}d left | {n}d atsala |  |
| `status.owes` | Owes ·· | Ngongole ·  |  |
| `status.inGym` | In gym | Ali mu jimu |  |
| `status.noCheckout` | No check-out | Sanatuluke |  |
| `status.voided` | VOIDED | YALETSEDWA |  |
| `status.frozen` | Frozen | Yoimitsidwa |  |
| `status.archived` | Archived | Yosungidwa |  |
| `time.h` | h | ola |  |
| `time.min` | min | mph |  |
| `method.cash` | Cash | Cash |  |
| `method.airtel_money` | Airtel Money | Airtel Money |  |
| `method.tnm_mpamba` | TNM Mpamba | TNM Mpamba |  |
| `method.bank` | Bank | Banki |  |
| `method.card` | Card | Khadi |  |
| `login.subtitle` | Management portal | Malo oyang’anira |  |
| `login.identifier` | Phone or email | Foni kapena imelo |  |
| `login.password` | Password | Chinsinsi |  |
| `login.signIn` | Sign in | Lowani |  |
| `login.signingIn` | Signing in… | Mukulowa… |  |
| `login.photoAlt` | A muscular young man in a gym looking down at his flexed arm | Mnyamata wa minofu ali mu jimu akuyang’ana dzanja lake |  |
| `login.langLabel` | Language | Chiyankhulo |  |
| `home.hello` | Hello, {name} | Moni, {name} |  |
| `home.today` | Today | Lero |  |
| `home.checkins` | Check-ins | Olowa |  |
| `home.moneyReceived` | Money received | Ndalama zalowa |  |
| `home.thisMonth` | This month | Mwezi uno |  |
| `home.income` | Income | Ndalama zonse |  |
| `home.newMembers` | New members | Atsopano |  |
| `home.needsAttention` | Needs attention | Zofunika kuyang’ana |  |
| `home.expiringSoon` | Expiring soon | Akutha posachedwa |  |
| `home.didntCheckOut` | Didn't check out | Anaiwala kutuluka |  |
| `home.last7` | last 7 days | masiku 7 apitawa |  |
| `home.owingMoney` | Owing money | Ngongole |  |
| `home.checkedInToday` | Checked in today | Olowa lero |  |
| `home.noCheckinsToday` | No check-ins yet today. | Palibe walowa lero. |  |
| `home.planExpiredSuffix` | ·· plan expired |  · pulani yatha |  |
| `home.in` | In {time} | Walowa {time} |  |
| `home.out` | Out {time} | Watuluka {time} |  |
| `checkin.title` | Check-in | Kulowa |  |
| `checkin.search` | Search members | Fufuzani mamembala |  |
| `checkin.placeholder` | Name, phone or member code | Dzina, foni kapena nambala |  |
| `checkin.hint` | Type to find a member, then tap them. | Lembani kuti mufufuze membala, kenako mum’dinde. |  |
| `checkin.noMatch` | No match. | Palibe wopezeka. |  |
| `checkin.addMember` | Add member | Onjezani membala |  |
| `checkin.checkedIn` | {name} checked in | {name} walowa |  |
| `checkin.checkedInAt` | Checked in {time} | Walowa nthawi {time} |  |
| `checkin.next` | Next member | Membala wotsatira |  |
| `checkin.noPlanYet` | No plan yet | Alibe pulani |  |
| `checkin.stateExpired` | EXPIRED | YATHA |  |
| `checkin.stateExpiring` | EXPIRING SOON | AKUTHA POSACHEDWA |  |
| `checkin.stateActive` | ACTIVE | AKUMABWERA | ✓ owner |
| `checkin.planEnds` | {plan} · ends {date} ({status}) | {plan} · ikutha {date} ({status}) |  |
| `checkin.sellToStart` | Sell a plan to get started | Gulitsani pulani kuti ayambe |  |
| `checkin.owes` | Owes {amount} | Ngongole: {amount} |  |
| `checkin.inSince` | In since {time} | Ali mkati kuyambira {time} |  |
| `checkin.alreadyToday` | Already checked in today at {time}. | Walowa kale lero nthawi {time}. |  |
| `checkin.again` | Check in again anyway | Lowetsaninso mulimonse |  |
| `checkin.button` | Check in | Lowetsani |  |
| `checkin.letIn` | Let in anyway (expired) | Lowetsani mulimonse (yatha) |  |
| `checkin.renewNow` | Renew now | Kuyambilanso tsopano | ✓ owner |
| `checkin.openProfile` | Open profile | Onani mbiri |  |
| `checkin.checkOut` | Check out | Kutuluka |  |
| `checkin.checkingOut` | Checking out… | Ikulemba… |  |
| `members.title` | Members | Mamembala |  |
| `members.add` | + Add | + Onjezani |  |
| `members.search` | Search members | Fufuzani mamembala |  |
| `members.placeholder` | Search name, phone or code | Dzina, foni kapena nambala |  |
| `members.filter` | Filter members | Sefani mamembala |  |
| `members.none` | No members found. | Palibe mamembala opezeka. |  |
| `payments.title` | Payments | Malipiro | ✓ owner |
| `payments.period` | Period | Nthawi |  |
| `payments.days7` | 7 days | Masiku 7 |  |
| `payments.from` | From | Kuyambira |  |
| `payments.to` | To | Mpaka |  |
| `payments.allMethods` | All methods | Njira zonse |  |
| `payments.count_one` | {n} payment | Malipiro {n} |  |
| `payments.count_other` | {n} payments | Malipiro {n} |  |
| `payments.voidedCount` | {n} voided | {n} oletsedwa |  |
| `payments.none` | No payments in this range. | Palibe malipiro pa nthawi imeneyi. |  |
| `profile.title` | Member | Membala |  |
| `profile.noPlanState` | NO PLAN | ALIBE PULANI |  |
| `profile.endsStatus` | {plan} · ends {date} · {status} | {plan} · ikutha {date} · {status} |  |
| `profile.noPlanSold` | No plan sold yet | Sanagulidwe pulani |  |
| `profile.owes` | Owes {amount} | Ali ndi ngongole ya {amount} |  |
| `profile.fullyPaid` | Fully paid | Walipira zonse |  |
| `profile.account` | Account: {status} | Akaunti: {status} |  |
| `profile.inGymSince` | since {time} | kuyambira {time} |  |
| `profile.sellPlan` | Sell plan | Gulitsani pulani |  |
| `profile.renew` | Renew | Kuyambilanso | ✓ owner |
| `profile.recordPayment` | Record payment | Lembani malipiro |  |
| `profile.call` | Call | Imbirani |  |
| `profile.details` | Member details | Zambiri za membala |  |
| `profile.tabPayments` | Payments | Malipiro |  |
| `profile.tabAttendance` | Attendance | Kubwera |  |
| `profile.tabInfo` | Info | Zambiri |  |
| `profile.noPayments` | No payments yet. | Palibe malipiro. |  |
| `profile.plansSold` | Plans sold | Mapulani ogulitsidwa |  |
| `profile.joined` | Joined | Analowa |  |
| `profile.totalVisits` | Total visits | Maulendo onse |  |
| `profile.noVisits` | No visits yet. | Sanabwerepo. |  |
| `profile.todaySuffix` | ·· Today |  · Lero |  |
| `profile.visitLine` | In {inTime} · {outPart} | Walowa {inTime} · {outPart} |  |
| `profile.outAt` | Out {time} | Watuluka {time} |  |
| `profile.planWasExpired` | Plan was expired | Pulani inali itatha |  |
| `profile.loadMore` | Load more | Onetsani zina |  |
| `forms.editMember` | Edit member | Sinthani membala |  |
| `forms.archivedHide` | Archived (hide) | Yosungidwa (obisa) |  |
| `forms.amountPaid` | Amount paid (MWK) | Ndalama zolipidwa (MWK) |  |
| `forms.amount` | Amount (MWK) | Ndalama (MWK) |  |
| `forms.reference` | Reference (transaction ID) | Nambala ya transaction |  |
| `forms.startDate` | Start date | Tsiku loyambira |  |
| `forms.discount` | Discount (MWK) | Kuchotsera (MWK) |  |
| `forms.toPay` | To pay: | Yoyenera kulipira: |  |
| `forms.balanceOwing` | Balance of {amount} will be owing. | Ngongole ya {amount} idzatsala. |  |
| `forms.pickPlan` | Pick a plan | Sankhani pulani |  |
| `forms.saveGetReceipt` | Save & get receipt | Sungani ndi kutenga risiti |  |
| `forms.renewTitle` | Renew / sell plan | Kuyambilanso / gulitsani pulani | ✓ owner |
| `forms.currentEnds` | current plan ends {date} | pulani ikutha {date} |  |
| `forms.recordTitle` | Record payment | Lembani malipiro |  |
| `forms.noBalance` | No balance owing | Alibe ngongole |  |
| `forms.savePayment` | Save payment | Sungani malipiro |  |
| `add.title` | Add member | Onjezani membala |  |
| `add.step1` | Step 1 of 2 · details | Gawo 1 la 2 · zambiri |  |
| `add.saveContinue` | Save & choose plan | Sungani, sankhani pulani |  |
| `add.choosePlan` | Choose plan | Sankhani pulani |  |
| `add.step2` | Step 2 of 2 · {name} saved ({code}) | Gawo 2 la 2 · {name} wasungidwa ({code}) |  |
| `add.skip` | Skip for now | Dumphani pakali pano |  |
| `receipt.title` | Receipt | Risiti |  |
| `receipt.void` | VOID · {reason} | YALETSEDWA · {reason} |  |
| `receipt.recordedBy` | Recorded by | Analemba ndi |  |
| `receipt.print` | Print / save PDF | Sindikizani / PDF |  |
| `receipt.backToMember` | Back to member | Bwererani kwa membala |  |
| `receipt.voidThis` | Void this payment | Letsani malipiro awa |  |
| `receipt.reason` | Reason for voiding | Chifukwa choletsera |  |
| `receipt.confirmVoid` | Confirm void | Tsimikizani kuletsa |  |
| `missing.title` | Didn't check out | Anaiwala kutuluka |  |
| `missing.setTime` | Set check-out time | Ikani nthawi yotuluka |  |
| `missing.leftAt` | Left at (after {time}), 24-hour | Anatuluka nthawi (pambuyo pa {time}), maola 24 |  |
| `missing.hour` | Hour | Ola |  |
| `missing.minute` | Minute | Mphindi |  |
| `missing.hh` | HH | OO |  |
| `missing.mm` | MM | MM |  |
| `missing.lastDays` | Last {n} days | Masiku {n} apitawa |  |
| `missing.allDone` | Everyone checked out. Nothing to fix. | Onse adatuluka. Palibe choyenera kukonza. |  |
| `missing.inLine` | {code} · In {time} | {code} · Walowa {time} |  |
| `more.title` | More | Zina |  |
| `more.signedInAs` | Signed in as {name} | Mwalowa ngati {name} |  |
| `more.plans` | Plans & prices | Mapulani ndi mitengo |  |
| `more.management` | Management portal | Malo oyang’anira |  |
| `more.settings` | Settings | Zosintha |  |
| `more.logout` | Log out | Tulukani |  |
| `settings.title` | Settings | Zosintha |  |
| `settings.gymName` | Gym name | Dzina la jimu |  |
| `settings.expiringMeans` | "Expiring soon" means | “Akutha posachedwa” ndi |  |
| `settings.daysOrFewer` | {n} days or fewer left | masiku {n} kapena ochepera |  |
| `settings.currency` | Currency | Ndalama |  |
| `settings.currencyValue` | MWK (Malawi Kwacha) | MWK (Kwacha ya Malawi) |  |
| `settings.signedIn` | Signed in | Walowa |  |
| `settings.language` | Language / Chiyankhulo | Language / Chiyankhulo |  |
| `settings.later` | More settings (receipt footer, logo, data export) come in later phases. | Zosintha zina (mapeto a risiti, logo, kutenga data) zibwera mtsogolo. |  |
| `plans.title` | Plans & prices | Mapulani ndi mitengo |  |
| `plans.new` | + New | + Yatsopano |  |
| `plans.note` | Changing a price does not change plans already sold. | Kusintha mtengo sikusintha mapulani ogulitsidwa kale. |  |
| `plans.duration` | Duration (days) | Nthawi (masiku) |  |
| `plans.price` | Price (MWK) | Mtengo (MWK) |  |
| `plans.save` | Save plan | Sungani pulani |  |
| `mgmt.title` | Management portal | Malo oyang’anira |  |
| `mgmt.email` | Email (optional) | Imelo (si yofunika) |  |
| `mgmt.password` | Password (min 8) | Chinsinsi (zosachepera 8) |  |
| `mgmt.addAccount` | Add manager account | Onjezani akaunti ya manejala |  |
| `err.network` | Cannot reach the server. Check your internet and try again. | Sitingafike ku seva. Onani intaneti ndi kuyesanso. |  |
| `err.requestFailed` | Request failed ({n}) | Pempho silinatheke ({n}) |  |
| `err.invalid` | Please check what you entered and try again. | Onani zomwe mwalemba ndi kuyesanso. |  |
| `err.badDate` | Use YYYY-MM-DD | Gwiritsani ntchito mtundu wa YYYY-MM-DD |  |
| `err.generic` | Something went wrong | Pali cholakwika. Yesaninso. |  |
| `err.invalidJson` | Invalid JSON | Zomwe zatumizidwa sizolondola |  |
| `err.tooManyLogins` | Too many login attempts. Try again in 15 minutes. | Mwayesa kangapo. Yesaninso pakatha mphindi 15. |  |
| `err.wrongLogin` | Wrong phone/email or password | Foni/imelo kapena chinsinsi sizolondola |  |
| `err.notLoggedIn` | Not logged in | Simunalowe |  |
| `err.sessionExpired` | Session expired | Nthawi yatha, lowaninso |  |
| `err.accountDisabled` | Account disabled | Akaunti yazimitsidwa |  |
| `err.planNotFound` | Plan not found | Pulani sinapezeke |  |
| `err.planNotFoundInactive` | Plan not found or inactive | Pulani sinapezeke kapena yazimitsidwa |  |
| `err.memberNotFound` | Member not found | Membala sanapezeke |  |
| `err.discountTooBig` | Discount cannot be more than the price | Kuchotsera sikungapose mtengo |  |
| `err.subNotMember` | Subscription does not belong to this member | Pulani iyi si ya membala uyu |  |
| `err.paymentNotFound` | Payment not found | Malipiro sanapezeke |  |
| `err.alreadyVoided` | Payment is already voided | Malipiro awa aletsedwa kale |  |
| `err.alreadyCheckedIn` | Already checked in today | Walowa kale lero |  |
| `err.checkinNotFound` | Check-in not found | Kulowa sikunapezeke |  |
| `err.alreadyCheckedOut` | Already checked out | Watuluka kale |  |
| `err.coBeforeCi` | Check-out must be after check-in | Kutuluka kuyenera kukhala pambuyo pa kulowa |  |
| `err.coBeforeCiTime` | Check-out must be after the check-in time | Nthawi yotuluka iyenera kukhala pambuyo pa nthawi yolowa |  |
| `err.earlierDay` | This visit is from an earlier day and can no longer be checked out | Ulendowu ndi wa tsiku lapitalo, sungalembedwenso kutuluka |  |
| `err.coFuture` | Check-out cannot be in the future | Nthawi yotuluka siingakhale mtsogolo |  |
| `err.phoneUsed` | That phone or email is already used | Foni kapena imelo imeneyo ikugwiritsidwa kale ntchito |  |
| `err.selfDisable` | You can't disable your own account | Simungathe kuzimitsa akaunti yanu |  |
| `err.ownerNotFound` | Owner not found | Akaunti sinapezeke |  |
| `err.notFound` | Not found | Sizinapezeke |  |

## New and changed strings (2026-11-26: roles, My account, audit fixes) - all unchecked

| Key | English | Chichewa | check |
|---|---|---|---|
| `checkin.notAllowed` | Not allowed in (plan expired, frozen or not started). Logged as not allowed. | Sanaloledwe (pulani yatha, yoimitsidwa kapena sinayambe). Zalembedwa. | NEW / unchecked (changed) |
| `mgmt.intro` | The owner and manager accounts that can sign in to this app. | Maakaunti a mwini ndi manejala omwe angalowe mu app iyi. | NEW / unchecked (changed) |
| `common.retry` | Retry | Yesaninso | NEW / unchecked |
| `common.loadMore` | Load more | Onetsani zina | NEW / unchecked |
| `app.offline` | Can't reach the server | Seva siikupezeka | NEW / unchecked |
| `app.offlineHint` | Check your connection and try again. | Onani intaneti ndi kuyesanso. | NEW / unchecked |
| `role.owner` | Owner | Mwini | NEW / unchecked |
| `role.manager` | Manager | Manejala | NEW / unchecked |
| `status.startsOn` | Starts {date} | Iyamba {date} | NEW / unchecked |
| `checkin.stateUpcoming` | NOT STARTED YET | SIYAYAMBA | NEW / unchecked |
| `checkin.stateFrozen` | FROZEN | YOIMITSIDWA | NEW / unchecked |
| `checkin.stateArchived` | ARCHIVED | YOSUNGIDWA | NEW / unchecked |
| `checkin.upcomingNote` | Not allowed in yet. | Sanaloledwe kulowa. | NEW / unchecked |
| `checkin.frozenNote` | Membership is frozen. | Umembala waimitsidwa. | NEW / unchecked |
| `checkin.archivedNote` | This member is archived. Renew to bring them back. | Membala uyu wasungidwa. Yambilaninso kuti abwerere. | NEW / unchecked |
| `checkin.letInFrozen` | Let in anyway (frozen) | Lowetsani mulimonse (yoimitsidwa) | NEW / unchecked |
| `checkin.letInUpcoming` | Let in anyway (not started) | Lowetsani mulimonse (sinayambe) | NEW / unchecked |
| `checkin.renewReactivate` | Renew / reactivate | Kuyambilanso / kubwezeretsa | NEW / unchecked |
| `welcome.reactivated` | Welcome back — member reactivated | Takulandirani kubwerera — membala wabwezeretsedwa | NEW / unchecked |
| `profile.nextPlan` | Next: {plan} from {date} | Chotsatira: {plan} kuyambira {date} | NEW / unchecked |
| `more.myAccount` | My account | Akaunti yanga | NEW / unchecked |
| `account.title` | My account | Akaunti yanga | NEW / unchecked |
| `account.role` | Role | Udindo | NEW / unchecked |
| `account.details` | Your details | Zambiri zanu | NEW / unchecked |
| `account.save` | Save changes | Sungani zosintha | NEW / unchecked |
| `account.saved` | Saved | Zasungidwa | NEW / unchecked |
| `account.changePassword` | Change password | Sinthani chinsinsi | NEW / unchecked |
| `account.currentPassword` | Current password | Chinsinsi chamakono | NEW / unchecked |
| `account.newPassword` | New password (8 to 72 characters) | Chinsinsi chatsopano (zilembo 8 mpaka 72) | NEW / unchecked |
| `account.confirmPassword` | Confirm new password | Bwerezani chinsinsi chatsopano | NEW / unchecked |
| `account.mismatch` | The two passwords do not match. | Zinsinsi ziwirizo sizofanana. | NEW / unchecked |
| `account.passwordChanged` | Password changed. Other devices were logged out. | Chinsinsi chasinthidwa. Zipangizo zina zatulutsidwa. | NEW / unchecked |
| `account.logoutAll` | Log out all devices | Tulutsani pa zipangizo zonse | NEW / unchecked |
| `account.logoutAllHelp` | Signs you out everywhere, including this phone. | Zikutulutsani paliponse, kuphatikizapo foni iyi. | NEW / unchecked |
| `mgmt.accounts` | Owner and manager accounts | Maakaunti a mwini ndi manejala | NEW / unchecked |
| `mgmt.resetPassword` | Reset password | Bwezeretsani chinsinsi | NEW / unchecked |
| `mgmt.newPassword` | New password (min 8) | Chinsinsi chatsopano (zosachepera 8) | NEW / unchecked |
| `mgmt.setPassword` | Set new password | Ikani chinsinsi chatsopano | NEW / unchecked |
| `mgmt.passwordReset` | Password reset. They were logged out. | Chinsinsi chasinthidwa. Atulutsidwa. | NEW / unchecked |
| `mgmt.noManager` | No manager account yet. | Palibe akaunti ya manejala. | NEW / unchecked |
| `mgmt.ownerNote` | Owner account: change it in My account. | Akaunti ya mwini: isinthireni mu Akaunti yanga. | NEW / unchecked |
| `plans.readOnly` | Only the owner can change plans and prices. | Mwini yekha ndiye angasinthe mapulani ndi mitengo. | NEW / unchecked |
| `err.forbidden` | Only the owner can do this | Mwini yekha ndiye angachite izi | NEW / unchecked |
| `err.crossSite` | Cross-site request blocked | Pempho lochokera malo ena lakanidwa | NEW / unchecked |
| `err.wrongCurrent` | Current password is wrong | Chinsinsi chamakono sicholondola | NEW / unchecked |
| `err.pwMismatch` | Passwords do not match | Zinsinsi sizofanana | NEW / unchecked |
| `err.pwShort` | Password must be at least 8 characters | Chinsinsi chiyenera kukhala ndi zilembo zosachepera 8 | NEW / unchecked |
| `err.pwLong` | Password is too long (max 72 bytes) | Chinsinsi nchachitali kwambiri (zosapitirira 72) | NEW / unchecked |
| `err.managerExists` | There is already a manager account | Pali kale akaunti ya manejala | NEW / unchecked |
| `err.ownerLocked` | Owner accounts cannot be changed here | Maakaunti a mwini sangasinthidwe pano | NEW / unchecked |
| `err.lastOwner` | The last active owner cannot be disabled or demoted | Mwini womaliza sangazimitsidwe kapena kutsitsidwa | NEW / unchecked |
| `err.archived` | Member is archived. Renew to reactivate. | Membala wasungidwa. Yambilaninso kuti abwerere. | NEW / unchecked |
| `err.startRange` | Start date must be within 30 days back and 60 days ahead | Tsiku loyambira likhale pakati pa masiku 30 apitawo ndi 60 akubwera | NEW / unchecked |
| `err.idUsed` | That request id was already used for something else | Pempho ili lagwiritsidwa ntchito kale kwina | NEW / unchecked |
| `err.recordExists` | That record already exists | Izi zilipo kale | NEW / unchecked |
| `err.relatedMissing` | A related record was not found | Chinthu chogwirizana sichinapezeke | NEW / unchecked |
| `err.valueNotAllowed` | A value is not allowed | Chimodzi mwa zomwe mwalemba sichiloledwa | NEW / unchecked |
| `err.numberRange` | A number is out of range | Nambala yapitirira malire | NEW / unchecked |
| `err.invalidValue` | Invalid value | Zomwe mwalemba sizolondola | NEW / unchecked |
| `err.tooLarge` | Request too large | Pempho ndi lalikulu kwambiri | NEW / unchecked |
