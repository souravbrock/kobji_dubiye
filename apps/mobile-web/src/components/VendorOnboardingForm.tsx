import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { vendorOnboardingSchema } from '@kobji/shared';
import { useAuth } from '../context/AuthContext';
import {
  getMyVendorProfile,
  listMyVendorChangeRequests,
  submitVendorChangeRequest,
  submitVendorOnboarding,
  uploadDocument,
} from '../lib/vendor-admin-api';
import { colors, radii } from '../theme/tokens';
import { MapPicker, PickedLocation } from './MapPicker';
import { AppModal, Button, Card, Input, LoadingState, StatusBadge, useToast } from './ui';

export function VendorOnboardingForm() {
  const { accessToken, user } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [vendor, setVendor] = useState<Record<string, unknown> | null>(null);
  const [changeRequests, setChangeRequests] = useState<Array<Record<string, unknown>>>([]);

  const [businessName, setBusinessName] = useState('');
  const [isBusiness, setIsBusiness] = useState(false);
  const [govtIdName, setGovtIdName] = useState(user?.fullName ?? '');
  const [contactPhone, setContactPhone] = useState(user?.phone ?? '');
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [location, setLocation] = useState<PickedLocation>({
    latitude: 22.5744,
    longitude: 88.4904,
    formattedAddress: 'Shukhobrishti, Action Area III, New Town, Kolkata 700135',
  });
  const [postalCode, setPostalCode] = useState('700135');
  const [fssaiNumber, setFssaiNumber] = useState('');
  const [fssaiCertificateUrl, setFssaiCertificateUrl] = useState('');
  const [authorizedPersonName, setAuthorizedPersonName] = useState('');
  const [authorizedPersonPhone, setAuthorizedPersonPhone] = useState('');
  const [authorizedPersonEmail, setAuthorizedPersonEmail] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankAccountName, setBankAccountName] = useState(user?.fullName ?? '');
  const [serviceRadiusMeters, setServiceRadiusMeters] = useState('3000');

  const [changeModalOpen, setChangeModalOpen] = useState(false);
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newRadius, setNewRadius] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadProfile = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await getMyVendorProfile(accessToken);
      setVendor(res.vendor);
      if (res.vendor) {
        const crs = await listMyVendorChangeRequests(accessToken);
        setChangeRequests(crs);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load vendor profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProfile();
  }, [accessToken]);

  const handleUploadFssai = async () => {
    if (!accessToken) return;
    try {
      const res = await uploadDocument(accessToken, 'fssai-certificate.pdf', 'application/pdf');
      setFssaiCertificateUrl(res.fileUrl);
      showToast('FSSAI certificate uploaded', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  };

  const handleSubmit = async () => {
    if (!accessToken) return;
    const parsed = vendorOnboardingSchema.safeParse({
      businessName,
      isBusiness,
      govtIdName,
      contactPhone,
      contactEmail,
      pickupAddress: {
        label: 'Kitchen Pickup',
        line1: location.formattedAddress,
        city: 'Kolkata',
        postalCode,
        latitude: location.latitude,
        longitude: location.longitude,
      },
      fssaiNumber,
      fssaiCertificateUrl,
      authorizedPersonName: isBusiness ? authorizedPersonName : undefined,
      authorizedPersonPhone: isBusiness ? authorizedPersonPhone : undefined,
      authorizedPersonEmail: isBusiness ? authorizedPersonEmail : undefined,
      bankAccountNumber,
      bankIfsc,
      bankAccountName,
      operatingHours: { breakfast: '07:30-10:30', lunch: '12:00-15:00', dinner: '19:30-22:30' },
      serviceRadiusMeters: Number(serviceRadiusMeters),
    });

    if (!parsed.success) {
      showToast(parsed.error.errors[0]?.message ?? 'Please check all fields', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitVendorOnboarding(accessToken, parsed.data);
      setVendor(created);
      showToast('Vendor profile submitted and locked for admin review', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestChange = async () => {
    if (!accessToken) return;
    const changes: Record<string, unknown> = {};
    if (newContactPhone.trim()) changes.contactPhone = newContactPhone.trim();
    if (newRadius.trim()) changes.serviceRadiusMeters = Number(newRadius.trim());
    if (Object.keys(changes).length === 0) {
      showToast('Enter at least one field to update', 'error');
      return;
    }
    try {
      await submitVendorChangeRequest(accessToken, { requestedChanges: changes });
      showToast('Change request submitted for admin approval', 'success');
      setChangeModalOpen(false);
      setNewContactPhone('');
      setNewRadius('');
      await loadProfile();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit change request', 'error');
    }
  };

  if (loading) return <LoadingState message="Loading vendor profile..." />;

  if (vendor) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Card
          title={String(vendor.businessName ?? 'Vendor Profile')}
          subtitle="Locked after submission — changes require admin approval"
        >
          <StatusBadge status={String(vendor.approvalStatus ?? 'PENDING')} />
          <Text style={styles.field}>Govt ID Name: {String(vendor.govtIdName)}</Text>
          <Text style={styles.field}>FSSAI: {String(vendor.fssaiNumber)}</Text>
          <Text style={styles.field}>Phone: {String(vendor.contactPhone)}</Text>
          <Text style={styles.field}>Email: {String(vendor.contactEmail)}</Text>
          <Text style={styles.field}>Service Radius: {String(vendor.serviceRadiusMeters)} m</Text>
          {vendor.rejectionReason ? (
            <Text style={styles.rejection}>Reason: {String(vendor.rejectionReason)}</Text>
          ) : null}
          <Button
            title="Request Profile Change"
            variant="outline"
            onPress={() => setChangeModalOpen(true)}
          />
        </Card>

        {changeRequests.length > 0 ? (
          <Card title="Change Requests">
            {changeRequests.map((cr) => (
              <View key={String(cr.id)} style={styles.crRow}>
                <StatusBadge status={String(cr.status)} />
                <Text style={styles.field}>{JSON.stringify(cr.requestedChanges)}</Text>
              </View>
            ))}
          </Card>
        ) : null}

        <AppModal
          visible={changeModalOpen}
          title="Request Profile Change"
          onClose={() => setChangeModalOpen(false)}
        >
          <Input
            label="New Contact Phone (optional)"
            value={newContactPhone}
            onChangeText={setNewContactPhone}
          />
          <Input
            label="New Service Radius in meters (optional)"
            value={newRadius}
            onChangeText={setNewRadius}
            keyboardType="numeric"
          />
          <Button title="Submit Change Request" onPress={() => void handleRequestChange()} />
        </AppModal>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card
        title="Vendor Onboarding Details"
        subtitle="Once submitted, your profile locks until admin reviews it."
      >
        <Input
          label="Kitchen / Business Name"
          value={businessName}
          onChangeText={setBusinessName}
        />
        <Pressable style={styles.toggleRow} onPress={() => setIsBusiness((v) => !v)}>
          <Text style={styles.toggleLabel}>
            {isBusiness ? '☑ Registered Food Business' : '☐ Individual Home Cook'}
          </Text>
        </Pressable>
        <Input label="Name as per Government ID" value={govtIdName} onChangeText={setGovtIdName} />
        <Input label="Order Contact Phone" value={contactPhone} onChangeText={setContactPhone} />
        <Input label="Order Contact Email" value={contactEmail} onChangeText={setContactEmail} />
        <MapPicker label="Pickup Location" value={location} onChange={setLocation} />
        <Input
          label="PIN Code"
          value={postalCode}
          onChangeText={setPostalCode}
          keyboardType="number-pad"
        />
        <Input
          label="FSSAI Licence Number (14 digits)"
          value={fssaiNumber}
          onChangeText={setFssaiNumber}
          keyboardType="number-pad"
        />
        <Button
          title={fssaiCertificateUrl ? 'FSSAI Certificate Uploaded ✓' : 'Upload FSSAI Certificate'}
          variant="outline"
          onPress={() => void handleUploadFssai()}
        />

        {isBusiness ? (
          <>
            <Input
              label="Authorised Person Name"
              value={authorizedPersonName}
              onChangeText={setAuthorizedPersonName}
            />
            <Input
              label="Authorised Person Phone"
              value={authorizedPersonPhone}
              onChangeText={setAuthorizedPersonPhone}
            />
            <Input
              label="Authorised Person Email"
              value={authorizedPersonEmail}
              onChangeText={setAuthorizedPersonEmail}
            />
          </>
        ) : null}

        <Input
          label="Bank Account Number"
          value={bankAccountNumber}
          onChangeText={setBankAccountNumber}
        />
        <Input
          label="IFSC Code"
          value={bankIfsc}
          onChangeText={setBankIfsc}
          autoCapitalize="characters"
        />
        <Input
          label="Bank Account Holder Name"
          value={bankAccountName}
          onChangeText={setBankAccountName}
        />
        <Input
          label="Service Radius (meters)"
          value={serviceRadiusMeters}
          onChangeText={setServiceRadiusMeters}
          keyboardType="numeric"
        />

        <Button
          title="Submit Vendor Details"
          loading={submitting}
          onPress={() => void handleSubmit()}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16, paddingBottom: 32 },
  field: { fontSize: 14, color: colors.textSecondary },
  rejection: { fontSize: 13, color: colors.danger, fontWeight: '600' },
  toggleRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  toggleLabel: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  crRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 6,
  },
});
