import { InitialSchema1732531200000 } from './1732531200000-InitialSchema';
import { AddTenantSupport1732531200001 } from './1732531200001-AddTenantSupport';
import { AddFraudTables1732531200002 } from './1732531200002-AddFraudTables';
import { AddPay2LocalProvider1732617600000 } from './1732617600000-AddPay2LocalProvider';

export const migrations = [
  InitialSchema1732531200000,
  AddTenantSupport1732531200001,
  AddFraudTables1732531200002,
  AddPay2LocalProvider1732617600000,
];
