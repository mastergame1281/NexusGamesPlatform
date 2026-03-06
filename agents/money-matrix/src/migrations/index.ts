import { InitialSchema1732531200000 } from './1732531200000-InitialSchema';
import { AddTenantSupport1732531200001 } from './1732531200001-AddTenantSupport';
import { AddFraudTables1732531200002 } from './1732531200002-AddFraudTables';
import { AddPay2LocalProvider1732617600000 } from './1732617600000-AddPay2LocalProvider';
import { AddNewModules1733840000000 } from './1733840000000-AddNewModules';
import { AddTenantPaymentProviders1733926800000 } from './1733926800000-AddTenantPaymentProviders';
import { AddAMLTables1734174000000 } from './1734174000000-AddAMLTables';
import { CreatePCIAccessLogsTable1734200000000 } from './1734200000000-CreatePCIAccessLogsTable';
import { AddCircuitBreakerStates1734821000000 } from './1734821000000-AddCircuitBreakerStates';
import { AddMissingApprovalRuleColumns1735689600000 } from './1735689600000-AddMissingApprovalRuleColumns';
import { AddFraudChecksTable1735700000000 } from './1735700000000-AddFraudChecksTable';
import { AddJB007Provider1740000000000 } from './1740000000000-AddJB007Provider';
import { AddNativePayProvider1740000000001 } from './1740000000001-AddNativePayProvider';
import { AddMobCashWithdrawals1740000000002 } from './1740000000002-AddMobCashWithdrawals';
import { EnableJB007Withdrawal1741000000000 } from './1741000000000-EnableJB007Withdrawal';

export const migrations = [
  InitialSchema1732531200000,
  AddTenantSupport1732531200001,
  AddFraudTables1732531200002,
  AddPay2LocalProvider1732617600000,
  AddNewModules1733840000000,
  AddTenantPaymentProviders1733926800000,
  AddAMLTables1734174000000,
  CreatePCIAccessLogsTable1734200000000,
  AddCircuitBreakerStates1734821000000,
  AddMissingApprovalRuleColumns1735689600000,
  AddFraudChecksTable1735700000000,
  AddJB007Provider1740000000000,
  AddNativePayProvider1740000000001,
  AddMobCashWithdrawals1740000000002,
  EnableJB007Withdrawal1741000000000,
];
