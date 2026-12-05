import { RolePlaceholder } from '../../src/components/RolePlaceholder';

export default function VendorOrdersScreen() {
  return (
    <RolePlaceholder
      title="Vendor Orders"
      description="Accept verified orders, move them forward (Preparing -> Packing -> Packed -> Ready for pickup), and hand over via pickup code."
    />
  );
}
