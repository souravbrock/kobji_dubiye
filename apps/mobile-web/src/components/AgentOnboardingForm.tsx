import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { VEHICLE_TYPES, agentOnboardingSchema } from '@kobji/shared';
import { useAuth } from '../context/AuthContext';
import {
  getMyAgentProfile,
  submitAgentChangeRequest,
  submitAgentOnboarding,
} from '../lib/agent-admin-api';
import { uploadDocument } from '../lib/vendor-admin-api';
import { colors } from '../theme/tokens';
import { MapPicker, PickedLocation } from './MapPicker';
import { AppModal, Button, Card, Dropdown, Input, LoadingState, StatusBadge, useToast } from './ui';

export function AgentOnboardingForm() {
  const { accessToken, user, logout } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [agent, setAgent] = useState<Record<string, unknown> | null>(null);

  const [govtIdName, setGovtIdName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [location, setLocation] = useState<PickedLocation>({
    latitude: 22.5744,
    longitude: 88.4904,
    formattedAddress: 'Shukhobrishti, Action Area III, New Town, Kolkata 700135',
  });
  const [postalCode, setPostalCode] = useState('700135');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [govtIdUrl, setGovtIdUrl] = useState('');
  const [licenceNumber, setLicenceNumber] = useState('');
  const [licenceUrl, setLicenceUrl] = useState('');
  const [licenceExpiry, setLicenceExpiry] = useState('2028-12-31');
  const [vehicleType, setVehicleType] = useState<(typeof VEHICLE_TYPES)[number]>('BIKE');
  const [regNumber, setRegNumber] = useState('');
  const [rcUrl, setRcUrl] = useState('');
  const [insuranceUrl, setInsuranceUrl] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('2027-06-30');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [upiId, setUpiId] = useState('');

  const [changeModalOpen, setChangeModalOpen] = useState(false);
  const [newEmergencyPhone, setNewEmergencyPhone] = useState('');

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await getMyAgentProfile(accessToken);
      setAgent(res.agent);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load agent profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  const handleUpload = async (name: string, setter: (url: string) => void) => {
    if (!accessToken) return;
    const res = await uploadDocument(accessToken, name, 'application/pdf');
    setter(res.fileUrl);
    showToast(`${name} uploaded`, 'success');
  };

  const handleSubmit = async () => {
    if (!accessToken) return;
    const parsed = agentOnboardingSchema.safeParse({
      govtIdName,
      phone,
      email,
      homeAddress: {
        label: 'Home',
        line1: location.formattedAddress,
        city: 'Kolkata',
        postalCode,
        latitude: location.latitude,
        longitude: location.longitude,
      },
      profilePhotoUrl,
      govtIdUrl,
      drivingLicenceNumber: licenceNumber,
      drivingLicenceUrl: licenceUrl,
      drivingLicenceExpiresAt: licenceExpiry || undefined,
      vehicleType,
      registrationNumber: regNumber,
      rcDocumentUrl: rcUrl,
      insuranceDocumentUrl: insuranceUrl,
      insuranceExpiresAt: insuranceExpiry || undefined,
      emergencyContactName: emergencyName,
      emergencyContactPhone: emergencyPhone,
      upiId,
    });

    if (!parsed.success) {
      showToast(parsed.error.errors[0]?.message ?? 'Please check all fields', 'error');
      return;
    }

    try {
      const created = await submitAgentOnboarding(accessToken, parsed.data);
      setAgent(created);
      showToast('Agent profile submitted and locked for admin review', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed', 'error');
    }
  };

  if (loading) return <LoadingState message="Loading agent profile..." />;

  if (agent) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Card
          title={String(agent.govtIdName ?? 'Delivery Agent')}
          subtitle="Locked after submission — changes go through admin review"
        >
          <StatusBadge status={String(agent.approvalStatus ?? 'PENDING')} />
          <Text style={styles.meta}>
            Type: {String(agent.employmentType ?? 'THIRD_PARTY')}
            {agent.partnerCompanyName ? ` (${String(agent.partnerCompanyName)})` : ''}
          </Text>
          <Text style={styles.meta}>Licence: {String(agent.drivingLicenceNumber)}</Text>
          <Text style={styles.meta}>
            Licence Expires:{' '}
            {agent.drivingLicenceExpiresAt
              ? new Date(String(agent.drivingLicenceExpiresAt)).toLocaleDateString('en-IN')
              : 'Not set'}
          </Text>
          <View style={styles.actions}>
            <Button
              title="Request Profile Change"
              variant="outline"
              onPress={() => setChangeModalOpen(true)}
            />
            <Button title="Log Out" variant="ghost" onPress={() => void logout()} />
          </View>
        </Card>

        <AppModal
          visible={changeModalOpen}
          title="Request Profile Change"
          onClose={() => setChangeModalOpen(false)}
        >
          <Input
            label="New Emergency Contact Phone"
            value={newEmergencyPhone}
            onChangeText={setNewEmergencyPhone}
          />
          <Button
            title="Submit Change Request"
            onPress={async () => {
              if (!accessToken || !newEmergencyPhone.trim()) return;
              await submitAgentChangeRequest(accessToken, {
                requestedChanges: { emergencyContactPhone: newEmergencyPhone.trim() },
              });
              showToast('Change request submitted', 'success');
              setChangeModalOpen(false);
            }}
          />
        </AppModal>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card title="Delivery Agent Onboarding" subtitle="Complete all KYC and vehicle documents">
        <Input label="Name as per Government ID" value={govtIdName} onChangeText={setGovtIdName} />
        <Input label="Phone" value={phone} onChangeText={setPhone} />
        <Input label="Email" value={email} onChangeText={setEmail} />
        <MapPicker label="Home Address" value={location} onChange={setLocation} />
        <Input label="PIN Code" value={postalCode} onChangeText={setPostalCode} />

        <Button
          title={profilePhotoUrl ? 'Profile Photo Uploaded ✓' : 'Upload Profile Photo'}
          variant="outline"
          onPress={() => void handleUpload('profile-photo.jpg', setProfilePhotoUrl)}
        />
        <Button
          title={govtIdUrl ? 'Government ID Uploaded ✓' : 'Upload Government ID'}
          variant="outline"
          onPress={() => void handleUpload('govt-id.pdf', setGovtIdUrl)}
        />
        <Input
          label="Driving Licence Number"
          value={licenceNumber}
          onChangeText={setLicenceNumber}
        />
        <Input
          label="Driving Licence Expiry (YYYY-MM-DD)"
          value={licenceExpiry}
          onChangeText={setLicenceExpiry}
        />
        <Button
          title={licenceUrl ? 'Driving Licence Uploaded ✓' : 'Upload Driving Licence'}
          variant="outline"
          onPress={() => void handleUpload('driving-licence.pdf', setLicenceUrl)}
        />

        <Dropdown
          label="Vehicle Type"
          options={VEHICLE_TYPES.map((v) => ({ label: v, value: v }))}
          value={vehicleType}
          onChange={(v) => setVehicleType(v as (typeof VEHICLE_TYPES)[number])}
        />
        <Input label="Vehicle Registration Number" value={regNumber} onChangeText={setRegNumber} />
        <Input
          label="Insurance Expiry (YYYY-MM-DD)"
          value={insuranceExpiry}
          onChangeText={setInsuranceExpiry}
        />
        <Button
          title={rcUrl ? 'RC Document Uploaded ✓' : 'Upload RC Document'}
          variant="outline"
          onPress={() => void handleUpload('vehicle-rc.pdf', setRcUrl)}
        />
        <Button
          title={insuranceUrl ? 'Insurance Uploaded ✓' : 'Upload Insurance'}
          variant="outline"
          onPress={() => void handleUpload('vehicle-insurance.pdf', setInsuranceUrl)}
        />

        <Input
          label="Emergency Contact Name"
          value={emergencyName}
          onChangeText={setEmergencyName}
        />
        <Input
          label="Emergency Contact Phone"
          value={emergencyPhone}
          onChangeText={setEmergencyPhone}
        />
        <Input label="Payout UPI ID" value={upiId} onChangeText={setUpiId} />

        <Button title="Submit Agent Onboarding" onPress={() => void handleSubmit()} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14, paddingBottom: 32 },
  meta: { fontSize: 13, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10 },
});
